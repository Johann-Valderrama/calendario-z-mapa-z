use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub const ARCHIVO: &str = "vista-pedida.json";
const TEMPORAL: &str = "vista-pedida.json.tmp";
const SEGUNDOS_ANTES_DE_2001: f64 = 978_307_200.0;

pub fn cuando_ahora() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0) - SEGUNDOS_ANTES_DE_2001
}

pub fn texto(vista: &str, cuando: f64) -> String {
    serde_json::json!({ "vista": vista, "cuando": cuando }).to_string()
}

pub fn escribir(dir: &Path, vista: &str, cuando: f64) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(TEMPORAL);
    std::fs::write(&tmp, texto(vista, cuando)).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })?;
    std::fs::rename(&tmp, dir.join(ARCHIVO)).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })
}
