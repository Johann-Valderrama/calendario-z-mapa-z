use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use super::atomico::escribir_atomico;

const DARK: &str = "sfcal.dark";
const HOUR_HEIGHT: &str = "sfcal.hourHeight";
const SIDEBAR: &str = "sfcal.sidebarVisible";
const TODOIST_VISIBLE: &str = "sfcal.todoist.visible";
const DURACIONES: &str = "sfcal.task.durations";
const CAL_DEFECTO: &str = "sfcal.defaultCalendar";
const CAL_ESPEJO: &str = "sfcal.mirror.calendar";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Preferencias {
    pub dark: bool,
    pub hour_height: f64,
    pub sidebar_visible: bool,
    pub todoist_visible: bool,
    pub task_durations: IndexMap<String, i64>,
    pub default_calendar: Option<String>,
    pub mirror_calendar: Option<String>,
}

impl Default for Preferencias {
    fn default() -> Self {
        Preferencias {
            dark: true,
            hour_height: 60.0,
            sidebar_visible: true,
            todoist_visible: true,
            task_durations: IndexMap::new(),
            default_calendar: None,
            mirror_calendar: None,
        }
    }
}

pub fn ruta_prefs(carpeta: &Path) -> PathBuf {
    carpeta.join("prefs.json")
}

fn leer_objeto(ruta: &Path) -> Result<Option<Map<String, Value>>, String> {
    let bytes = match fs::read(ruta) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => {
            return Err(format!(
                "No se pudo abrir {}: {e}. Qué hacer: revisa que el archivo no esté bloqueado por otro programa.",
                ruta.display()
            ))
        }
    };
    match serde_json::from_slice::<Value>(&bytes) {
        Ok(Value::Object(m)) => Ok(Some(m)),
        Ok(_) | Err(_) => Err(format!(
            "{} no es un objeto JSON válido. Qué hacer: corrígelo a mano o bórralo; sin él la app usa los valores \
             por defecto y lo recrea al cambiar una preferencia.",
            ruta.display()
        )),
    }
}

fn desde_objeto(m: &Map<String, Value>) -> Preferencias {
    let def = Preferencias::default();
    let booleano = |k: &str, d: bool| m.get(k).and_then(Value::as_bool).unwrap_or(d);
    let texto = |k: &str| m.get(k).and_then(Value::as_str).map(str::to_string);
    let guardada = m.get(HOUR_HEIGHT).and_then(Value::as_f64).unwrap_or(0.0);
    let hour_height = if guardada == 0.0 { 60.0 } else { guardada.clamp(36.0, 140.0) };
    let task_durations = match m.get(DURACIONES) {
        Some(Value::Object(d)) => d
            .iter()
            .map(|(k, v)| {
                let n = v.as_i64().or_else(|| v.as_f64().filter(|f| f.fract() == 0.0).map(|f| f as i64))?;
                Some((k.clone(), n))
            })
            .collect::<Option<IndexMap<_, _>>>()
            .unwrap_or_default(),
        _ => def.task_durations,
    };
    Preferencias {
        dark: booleano(DARK, def.dark),
        hour_height,
        sidebar_visible: booleano(SIDEBAR, def.sidebar_visible),
        todoist_visible: booleano(TODOIST_VISIBLE, def.todoist_visible),
        task_durations,
        default_calendar: texto(CAL_DEFECTO),
        mirror_calendar: texto(CAL_ESPEJO),
    }
}

pub fn leer(carpeta: &Path) -> Result<Preferencias, String> {
    Ok(leer_objeto(&ruta_prefs(carpeta))?.map(|m| desde_objeto(&m)).unwrap_or_default())
}

pub fn guardar(carpeta: &Path, p: &Preferencias) -> Result<(), String> {
    let ruta = ruta_prefs(carpeta);
    let mut m = leer_objeto(&ruta)?.unwrap_or_default();
    m.insert(DARK.into(), Value::Bool(p.dark));
    m.insert(HOUR_HEIGHT.into(), serde_json::json!(p.hour_height));
    m.insert(SIDEBAR.into(), Value::Bool(p.sidebar_visible));
    m.insert(TODOIST_VISIBLE.into(), Value::Bool(p.todoist_visible));
    m.insert(DURACIONES.into(), serde_json::to_value(&p.task_durations).unwrap_or_default());
    for (k, v) in [(CAL_DEFECTO, &p.default_calendar), (CAL_ESPEJO, &p.mirror_calendar)] {
        match v {
            Some(s) => m.insert(k.into(), Value::String(s.clone())),
            None => m.remove(k),
        };
    }
    let datos = serde_json::to_vec_pretty(&Value::Object(m)).map_err(|e| format!("No se pudo serializar: {e}."))?;
    escribir_atomico(&ruta, &datos, "prefs").map_err(|e| {
        format!(
            "No se pudo guardar {}: {e}. El archivo anterior quedó intacto. Qué hacer: revisa el espacio en disco y \
             el permiso de escritura en la carpeta de datos.",
            ruta.display()
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn sin_archivo_devuelve_los_valores_de_c13() {
        let t = CarpetaTemporal::nueva("prefs-ausente");
        let p = leer(t.ruta()).unwrap();
        assert_eq!(p, Preferencias::default());
        assert!(p.dark && p.sidebar_visible && p.todoist_visible);
        assert_eq!(p.hour_height, 60.0);
        assert!(p.task_durations.is_empty() && p.default_calendar.is_none() && p.mirror_calendar.is_none());
        println!("PREFS por defecto={}", serde_json::to_string(&p).unwrap());
        assert!(!ruta_prefs(t.ruta()).exists(), "leer no crea el archivo");
    }

    #[test]
    fn clave_de_otro_tipo_toma_su_defecto_y_hour_height_se_acota() {
        let t = CarpetaTemporal::nueva("prefs-tipos");
        let caso = |json: &str| {
            fs::write(ruta_prefs(t.ruta()), json).unwrap();
            leer(t.ruta()).unwrap()
        };
        let p = caso(r#"{"sfcal.dark":"no","sfcal.sidebarVisible":false,"sfcal.hourHeight":"x","sfcal.defaultCalendar":3}"#);
        assert!(p.dark && !p.sidebar_visible);
        assert_eq!(p.hour_height, 60.0);
        assert_eq!(p.default_calendar, None);
        assert_eq!(caso(r#"{"sfcal.hourHeight":0}"#).hour_height, 60.0);
        assert_eq!(caso(r#"{"sfcal.hourHeight":10}"#).hour_height, 36.0);
        assert_eq!(caso(r#"{"sfcal.hourHeight":200}"#).hour_height, 140.0);
        assert_eq!(caso(r#"{"sfcal.hourHeight":79.5}"#).hour_height, 79.5);
        assert!(caso(r#"{"sfcal.task.durations":{"a":30,"b":"x"}}"#).task_durations.is_empty());
        assert_eq!(caso(r#"{"sfcal.task.durations":{"a":30,"b":45.0}}"#).task_durations.len(), 2);
    }

    #[test]
    fn guardar_conserva_claves_desconocidas_y_vuelve_igual() {
        let t = CarpetaTemporal::nueva("prefs-guardar");
        fs::write(ruta_prefs(t.ruta()), r#"{"NSWindow Frame main":"0 0 1280 800","sfcal.defaultCalendar":"viejo"}"#).unwrap();
        let mut p = leer(t.ruta()).unwrap();
        assert_eq!(p.default_calendar.as_deref(), Some("viejo"));
        p.dark = false;
        p.hour_height = 79.0;
        p.task_durations.insert("t01".into(), 90);
        p.default_calendar = None;
        p.mirror_calendar = Some("espejo@ejemplo.test".into());
        guardar(t.ruta(), &p).unwrap();
        assert_eq!(leer(t.ruta()).unwrap(), p);
        let m: Value = serde_json::from_slice(&fs::read(ruta_prefs(t.ruta())).unwrap()).unwrap();
        assert_eq!(m["NSWindow Frame main"], "0 0 1280 800");
        assert!(m.get(CAL_DEFECTO).is_none(), "None borra la clave");
        assert_eq!(m[DURACIONES]["t01"], 90);
    }

    #[test]
    fn archivo_roto_da_error_claro_y_no_se_pisa() {
        let t = CarpetaTemporal::nueva("prefs-roto");
        fs::write(ruta_prefs(t.ruta()), "[1,2").unwrap();
        let e = leer(t.ruta()).unwrap_err();
        assert!(e.contains("no es un objeto JSON válido") && e.contains("Qué hacer"), "{e}");
        assert!(guardar(t.ruta(), &Preferencias::default()).is_err());
        assert_eq!(fs::read(ruta_prefs(t.ruta())).unwrap(), b"[1,2");
    }
}
