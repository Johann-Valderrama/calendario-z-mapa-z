use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::State;

use super::atomico::escribir_atomico;
use super::Carpeta;

pub const ARG: &str = "--taller";
const TAREAS: &str = "taller-tareas.json";
const SEMILLA: &str = "todoist-fixture.json";

/// Sin `--local-dir` no se activa: la versión de taller nunca escribe sobre los datos reales.
pub fn activo(args: &[String]) -> bool {
    args.iter().any(|a| a == ARG) && args.iter().any(|a| a == "--local-dir")
}

fn ruta_tareas(carpeta: &Path) -> PathBuf {
    carpeta.join(TAREAS)
}

pub fn leer(carpeta: &Path) -> Result<Option<Value>, String> {
    for nombre in [TAREAS, SEMILLA] {
        let ruta = carpeta.join(nombre);
        match fs::read(&ruta) {
            Ok(bytes) => {
                return serde_json::from_slice(&bytes)
                    .map(Some)
                    .map_err(|e| format!("{} no es JSON válido ({e}). Bórralo o vuelve a correr el script del taller con -Reiniciar.", ruta.display()));
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => return Err(format!("No se pudo leer {}: {e}", ruta.display())),
        }
    }
    Ok(None)
}

pub fn guardar(carpeta: &Path, datos: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(datos).map_err(|e| e.to_string())?;
    escribir_atomico(&ruta_tareas(carpeta), &bytes, TAREAS).map_err(|e| format!("No se pudieron guardar las tareas del taller: {e}"))
}

#[tauri::command]
pub fn modo_taller() -> bool {
    activo(&std::env::args().collect::<Vec<_>>())
}

#[tauri::command(async)]
pub fn taller_leer_tareas(carpeta: State<'_, Carpeta>) -> Result<Option<Value>, String> {
    leer(&carpeta.0)
}

#[tauri::command(async)]
pub fn taller_guardar_tareas(carpeta: State<'_, Carpeta>, datos: Value) -> Result<(), String> {
    if !modo_taller() {
        return Err("La app no está en versión de taller: las tareas se guardan en Todoist.".into());
    }
    guardar(&carpeta.0, &datos)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn a(x: &[&str]) -> Vec<String> {
        x.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn solo_con_carpeta_aislada() {
        assert!(activo(&a(&["sfcal.exe", "--local-dir", "x", "--taller"])));
        assert!(!activo(&a(&["sfcal.exe", "--taller"])));
        assert!(!activo(&a(&["sfcal.exe", "--local-dir", "x"])));
    }

    #[test]
    fn lee_la_semilla_y_despues_lo_guardado() {
        let dir = std::env::temp_dir().join(format!("sfcal-taller-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(leer(&dir).unwrap(), None);
        fs::write(dir.join(SEMILLA), r#"{"tasks":[{"id":"t01"}]}"#).unwrap();
        assert_eq!(leer(&dir).unwrap(), Some(json!({ "tasks": [{ "id": "t01" }] })));
        guardar(&dir, &json!({ "tasks": [] })).unwrap();
        assert_eq!(leer(&dir).unwrap(), Some(json!({ "tasks": [] })));
        fs::write(dir.join(TAREAS), "{roto").unwrap();
        assert!(leer(&dir).unwrap_err().contains("-Reiniciar"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
