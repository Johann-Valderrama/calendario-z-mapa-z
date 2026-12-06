use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::State;

use crate::almacen::Carpeta;

pub const ARCHIVO: &str = "vista-pedida.json";
const VIGENCIA_S: f64 = 10.0;
const DE_1970_A_2001_S: f64 = 978_307_200.0;
const VISTAS: [&str; 8] = ["year", "month", "week", "fourDay", "day", "agenda", "tasks", "kanban"];

fn ahora_2001() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0) - DE_1970_A_2001_S
}

pub fn consumir(carpeta: &Path, ahora: f64) -> Option<String> {
    let ruta = carpeta.join(ARCHIVO);
    let texto = std::fs::read_to_string(&ruta).ok();
    let _ = std::fs::remove_file(&ruta);
    let v: serde_json::Value = serde_json::from_str(&texto?).ok()?;
    let vista = v.get("vista")?.as_str()?;
    let cuando = v.get("cuando")?.as_f64()?;
    let edad = ahora - cuando;
    (edad < VIGENCIA_S && edad > -VIGENCIA_S && VISTAS.contains(&vista)).then(|| vista.to_string())
}

#[tauri::command]
pub fn peticion_vista_consumir(carpeta: State<'_, Carpeta>) -> Option<String> {
    consumir(&carpeta.0, ahora_2001())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn carpeta(nombre: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("sfcal-peticion-{nombre}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn pedir(d: &Path, texto: &str) {
        std::fs::write(d.join(ARCHIVO), texto).unwrap();
    }

    #[test]
    fn reciente_y_conocida_se_aplica_y_se_borra() {
        let d = carpeta("ok");
        pedir(&d, r#"{"vista":"fourDay","cuando":1000.5,"otro":1}"#);
        assert_eq!(consumir(&d, 1005.0).as_deref(), Some("fourDay"));
        assert!(!d.join(ARCHIVO).exists());
        assert_eq!(consumir(&d, 1005.0), None);
    }

    #[test]
    fn vieja_o_del_futuro_se_ignora_y_se_borra() {
        let d = carpeta("vieja");
        pedir(&d, r#"{"vista":"week","cuando":1000}"#);
        assert_eq!(consumir(&d, 1010.0), None);
        assert!(!d.join(ARCHIVO).exists());
        pedir(&d, r#"{"vista":"week","cuando":1000}"#);
        assert_eq!(consumir(&d, 990.0), None);
        pedir(&d, r#"{"vista":"week","cuando":1000}"#);
        assert_eq!(consumir(&d, 1009.9).as_deref(), Some("week"));
    }

    #[test]
    fn desconocida_monk_o_ilegible_se_ignora_y_se_borra() {
        let d = carpeta("rara");
        for t in [r#"{"vista":"monkMode","cuando":1000}"#, r#"{"vista":"radar","cuando":1000}"#, "no es json", r#"{"vista":"week"}"#] {
            pedir(&d, t);
            assert_eq!(consumir(&d, 1001.0), None, "{t}");
            assert!(!d.join(ARCHIVO).exists(), "{t}");
        }
    }

    #[test]
    fn sin_peticion_no_hay_nada() {
        assert_eq!(consumir(&carpeta("nada"), 1000.0), None);
    }
}
