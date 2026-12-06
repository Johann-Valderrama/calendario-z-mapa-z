use super::error::ErrorConectar;
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub struct Llave {
    pub client_id: String,
    pub client_secret: String,
}

#[derive(Deserialize)]
struct Cliente {
    client_id: Option<String>,
    client_secret: Option<String>,
}

#[derive(Deserialize)]
struct Archivo {
    installed: Option<Cliente>,
    web: Option<serde_json::Value>,
}

const HOLGURA: Duration = Duration::from_secs(2);

pub fn leer(datos: &[u8]) -> Result<Llave, ErrorConectar> {
    let a: Archivo = serde_json::from_slice(datos)
        .map_err(|_| ErrorConectar::new("llave-invalida", "el archivo no es un JSON de llave de Google"))?;
    let Some(c) = a.installed else {
        return Err(if a.web.is_some() {
            ErrorConectar::new("llave-web", "la llave es de tipo web, no de app de escritorio")
        } else {
            ErrorConectar::new("llave-invalida", "el JSON no trae la sección \"installed\"")
        });
    };
    match (c.client_id, c.client_secret) {
        (Some(id), Some(s)) if !id.trim().is_empty() && !s.trim().is_empty() => {
            Ok(Llave { client_id: id.trim().to_string(), client_secret: s.trim().to_string() })
        }
        _ => Err(ErrorConectar::new("llave-invalida", "a la llave le falta el client_id o el secreto")),
    }
}

pub fn nombre_de_llave(nombre: &str) -> bool {
    let n = nombre.to_ascii_lowercase();
    n.starts_with("client_secret_") && n.ends_with(".json")
}

pub fn nombre_corto(ruta: &Path) -> String {
    let n = ruta.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let corto: String = n.chars().take(16).collect();
    format!("{corto}….json")
}

pub fn buscar(dir: &Path, desde: Option<SystemTime>) -> Result<Option<(PathBuf, Llave)>, ErrorConectar> {
    let Ok(entradas) = fs::read_dir(dir) else { return Ok(None) };
    let limite = desde.map(|d| d.checked_sub(HOLGURA).unwrap_or(d));
    let mejor = entradas
        .filter_map(|e| e.ok())
        .filter(|e| e.file_name().to_str().is_some_and(nombre_de_llave))
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            if !m.is_file() {
                return None;
            }
            let t = m.modified().ok()?;
            limite.is_none_or(|l| t >= l).then_some((t, e.path()))
        })
        .max_by_key(|(t, _)| *t);
    let Some((_, ruta)) = mejor else { return Ok(None) };
    let datos = fs::read(&ruta).map_err(|e| ErrorConectar::new("llave-invalida", format!("no pude leer la llave: {e}")))?;
    leer(&datos).map(|l| Some((ruta, l)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    fn json_llave(id: &str, secreto: &str) -> String {
        serde_json::json!({ "installed": {
            "client_id": id, "project_id": "personal-mode-app", "auth_uri": "https://evil.test/auth",
            "token_uri": "https://evil.test/token", "client_secret": secreto, "redirect_uris": ["http://localhost"]
        }})
        .to_string()
    }

    fn poner_fecha(ruta: &Path, hace: Duration) {
        let f = fs::File::options().write(true).open(ruta).unwrap();
        f.set_modified(SystemTime::now() - hace).unwrap();
    }

    #[test]
    fn lee_installed_y_rechaza_lo_demas() {
        let l = leer(json_llave("123-x.apps.googleusercontent.com", "FAKE-secreto").as_bytes()).unwrap();
        assert_eq!((l.client_id.as_str(), l.client_secret.as_str()), ("123-x.apps.googleusercontent.com", "FAKE-secreto"));
        assert_eq!(leer(br#"{"web":{"client_id":"a","client_secret":"b"}}"#).err().unwrap().codigo, "llave-web");
        assert_eq!(leer(b"{no").err().unwrap().codigo, "llave-invalida");
        assert_eq!(leer(br#"{"installed":{"client_id":"a"}}"#).err().unwrap().codigo, "llave-invalida");
        assert_eq!(leer(br#"{"installed":{"client_id":" ","client_secret":"b"}}"#).err().unwrap().codigo, "llave-invalida");
        assert_eq!(leer(br#"{"otra":1}"#).err().unwrap().codigo, "llave-invalida");
    }

    #[test]
    fn nombres() {
        assert!(nombre_de_llave("client_secret_123-abc.apps.googleusercontent.com.json"));
        assert!(nombre_de_llave("Client_Secret_1 (1).JSON"));
        assert!(!nombre_de_llave("client_secret.json"));
        assert!(!nombre_de_llave("client_secret_1.json.crdownload"));
        assert!(!nombre_de_llave("mi_client_secret_1.json"));
        assert_eq!(nombre_corto(Path::new("client_secret_123-abcdefgh.json")), "client_secret_12….json");
    }

    #[test]
    fn solo_la_mas_reciente_desde_la_vigilancia_y_sin_abrir_otros_archivos() {
        let t = CarpetaTemporal::nueva("llave-buscar");
        let d = t.ruta();
        fs::write(d.join("client_secret_viejo.json"), "{rota").unwrap();
        poner_fecha(&d.join("client_secret_viejo.json"), Duration::from_secs(3600));
        fs::write(d.join("notas.json"), "{rota").unwrap();
        fs::write(d.join("client_secret_a.json.crdownload"), "{rota").unwrap();
        fs::create_dir(d.join("client_secret_carpeta.json")).unwrap();
        let desde = SystemTime::now();
        assert!(buscar(d, Some(desde)).unwrap().is_none(), "nada nuevo todavía");

        fs::write(d.join("client_secret_1-uno.json"), json_llave("uno", "S1")).unwrap();
        poner_fecha(&d.join("client_secret_1-uno.json"), Duration::from_secs(0));
        fs::write(d.join("client_secret_2-dos.json"), json_llave("dos", "S2")).unwrap();
        poner_fecha(&d.join("client_secret_2-dos.json"), Duration::from_secs(1));
        let (ruta, l) = buscar(d, Some(desde)).unwrap().unwrap();
        assert_eq!(ruta.file_name().unwrap(), "client_secret_1-uno.json");
        assert_eq!(l.client_id, "uno");

        let (ruta, _) = buscar(d, None).unwrap().unwrap();
        assert_eq!(ruta.file_name().unwrap(), "client_secret_1-uno.json");
        assert!(buscar(&d.join("no-existe"), None).unwrap().is_none());
    }

    #[test]
    fn la_mas_reciente_invalida_da_su_error() {
        let t = CarpetaTemporal::nueva("llave-invalida");
        let desde = SystemTime::now();
        fs::write(t.ruta().join("client_secret_w.json"), r#"{"web":{"client_id":"a","client_secret":"b"}}"#).unwrap();
        assert_eq!(buscar(t.ruta(), Some(desde)).err().unwrap().codigo, "llave-web");
    }
}
