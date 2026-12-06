use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_autostart::AutoLaunchManager;

use crate::almacen::Carpeta;

const ACTIVAR_EN_PRIMER_ARRANQUE: bool = true;

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct MarcasInicio {
    pub registrado: bool,
    pub visto: bool,
}

fn ruta(carpeta: &Path) -> std::path::PathBuf {
    carpeta.join("inicio.json")
}

pub fn leer(carpeta: &Path) -> MarcasInicio {
    std::fs::read_to_string(ruta(carpeta)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn guardar(carpeta: &Path, m: &MarcasInicio) -> Result<(), String> {
    std::fs::create_dir_all(carpeta).map_err(|e| format!("No se pudo crear la carpeta de datos: {e}"))?;
    let texto = serde_json::to_string_pretty(m).map_err(|e| e.to_string())?;
    std::fs::write(ruta(carpeta), texto).map_err(|e| format!("No se pudo guardar inicio.json: {e}"))
}

fn activar_ahora(disponible: bool, m: &MarcasInicio) -> bool {
    disponible && !m.registrado && ACTIVAR_EN_PRIMER_ARRANQUE
}

fn gestor(app: &AppHandle) -> Option<tauri::State<'_, AutoLaunchManager>> {
    app.try_state::<AutoLaunchManager>()
}

pub fn primer_arranque(app: &AppHandle, carpeta: &Path) {
    let Some(g) = gestor(app) else { return };
    let mut m = leer(carpeta);
    if m.registrado {
        return;
    }
    if activar_ahora(true, &m) {
        let _ = g.enable();
    }
    m.registrado = true;
    let _ = guardar(carpeta, &m);
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoInicio {
    pub disponible: bool,
    pub activo: bool,
    pub primera_vez: bool,
}

#[tauri::command]
pub fn inicio_estado(app: AppHandle, carpeta: State<'_, Carpeta>) -> InfoInicio {
    let m = leer(&carpeta.0);
    match gestor(&app) {
        Some(g) => InfoInicio { disponible: true, activo: g.is_enabled().unwrap_or(false), primera_vez: !m.visto },
        None => InfoInicio { disponible: false, activo: false, primera_vez: false },
    }
}

#[tauri::command]
pub fn inicio_fijar(app: AppHandle, carpeta: State<'_, Carpeta>, activo: bool) -> Result<bool, String> {
    let g = gestor(&app).ok_or("El arranque con la sesión solo está en la versión instalada de la app.")?;
    let r = if activo { g.enable() } else { g.disable() };
    r.map_err(|e| format!("No se pudo cambiar el arranque con la sesión: {e}"))?;
    let mut m = leer(&carpeta.0);
    m.registrado = true;
    let _ = guardar(&carpeta.0, &m);
    g.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn inicio_visto(carpeta: State<'_, Carpeta>) {
    let mut m = leer(&carpeta.0);
    if !m.visto {
        m.visto = true;
        let _ = guardar(&carpeta.0, &m);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn solo_activa_en_el_primer_arranque_y_con_plugin() {
        let nuevo = MarcasInicio::default();
        let hecho = MarcasInicio { registrado: true, visto: false };
        assert!(activar_ahora(true, &nuevo));
        assert!(!activar_ahora(false, &nuevo));
        assert!(!activar_ahora(true, &hecho));
    }

    #[test]
    fn sin_archivo_o_roto_son_las_marcas_por_defecto() {
        let t = CarpetaTemporal::nueva("inicio-defecto");
        assert_eq!(leer(t.ruta()), MarcasInicio::default());
        std::fs::write(ruta(t.ruta()), "{ no es json").unwrap();
        assert_eq!(leer(t.ruta()), MarcasInicio::default());
    }

    #[test]
    fn guarda_y_lee_las_marcas() {
        let t = CarpetaTemporal::nueva("inicio-ida-vuelta");
        let m = MarcasInicio { registrado: true, visto: true };
        guardar(t.ruta(), &m).unwrap();
        assert_eq!(leer(t.ruta()), m);
        let texto = std::fs::read_to_string(ruta(t.ruta())).unwrap();
        assert!(texto.contains("\"registrado\"") && texto.contains("\"visto\""));
    }

    #[test]
    fn una_clave_que_falta_toma_su_valor_por_defecto() {
        let t = CarpetaTemporal::nueva("inicio-parcial");
        std::fs::write(ruta(t.ruta()), r#"{"visto": true}"#).unwrap();
        assert_eq!(leer(t.ruta()), MarcasInicio { registrado: false, visto: true });
    }
}
