use crate::almacen::{todoist::leer_token, Carpeta};
use serde::Serialize;
use std::error::Error as _;
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::State;

const BASE_API: &str = "https://api.todoist.com/api/v1/";
const ARG_BASE: &str = "--todoist-base";
const OCULTO: &str = "<token oculto>";
#[cfg(windows)]
const ATAJO_BASE: &str = "%APPDATA%\\";
#[cfg(not(windows))]
const ATAJO_BASE: &str = "~/";

fn ruta_visible(archivo: &Path, base: Option<&str>) -> String {
    match base.filter(|b| !b.is_empty()).and_then(|b| archivo.strip_prefix(b).ok()) {
        Some(resto) => format!("{ATAJO_BASE}{}", resto.display()),
        None => archivo.display().to_string(),
    }
}

fn sin_token(carpeta: &Path) -> String {
    let base = std::env::var(crate::VAR_BASE).ok();
    format!("Todoist no está configurado ({})", ruta_visible(&carpeta.join("todoist.token"), base.as_deref()))
}

#[derive(Serialize, Debug)]
pub struct Respuesta {
    pub estado: u16,
    pub cuerpo: String,
}

fn base_local(url: &str) -> bool {
    let Some(resto) = url.strip_prefix("http://").or_else(|| url.strip_prefix("https://")) else { return false };
    let autoridad = resto.split('/').next().unwrap_or("");
    if autoridad.is_empty() || autoridad.contains('@') || autoridad.contains('\\') || autoridad.contains('#') {
        return false;
    }
    let host = match autoridad.strip_prefix('[') {
        Some(v6) => match v6.split_once(']') {
            Some((h, puerto)) if puerto.is_empty() || puerto.starts_with(':') => format!("[{h}]"),
            _ => return false,
        },
        None => autoridad.split(':').next().unwrap_or("").to_string(),
    };
    matches!(host.as_str(), "127.0.0.1" | "localhost" | "[::1]")
}

fn base_desde_args(args: &[String]) -> String {
    let pedida = args.iter().position(|a| a == ARG_BASE).and_then(|i| args.get(i + 1));
    match pedida {
        Some(u) if base_local(u) => {
            if u.ends_with('/') { u.clone() } else { format!("{u}/") }
        }
        _ => BASE_API.to_string(),
    }
}

fn ruta_valida(ruta: &str) -> bool {
    ruta.chars().next().is_some_and(|c| c.is_ascii_alphanumeric())
        && ruta.chars().all(|c| c.is_ascii_alphanumeric() || "/_-.?&=%:,".contains(c))
        && !ruta.contains("..")
        && !ruta.contains("//")
}

fn cliente() -> &'static reqwest::Client {
    static C: OnceLock<reqwest::Client> = OnceLock::new();
    C.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .redirect(reqwest::redirect::Policy::none())
            .user_agent("sfcal")
            .build()
            .expect("no se pudo crear el cliente HTTP")
    })
}

fn texto_error(e: &reqwest::Error, token: &str) -> String {
    let mut partes = vec![e.to_string()];
    let mut causa = e.source();
    while let Some(c) = causa {
        partes.push(c.to_string());
        causa = c.source();
    }
    partes.join(": ").replace(token, OCULTO)
}

pub async fn pedir(
    carpeta: &Path,
    base: &str,
    metodo: &str,
    ruta: &str,
    cuerpo: Option<&serde_json::Value>,
) -> Result<Respuesta, String> {
    let metodo = match metodo {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        otro => return Err(format!("Método HTTP no permitido para Todoist: {otro:?}. Solo GET y POST.")),
    };
    if !ruta_valida(ruta) {
        return Err(format!("Ruta de Todoist no válida: {ruta:?}."));
    }
    let token = leer_token(carpeta).ok_or_else(|| sin_token(carpeta))?.0;
    let mut req = cliente().request(metodo, format!("{base}{ruta}")).bearer_auth(&token);
    if let Some(c) = cuerpo {
        req = req.header("Content-Type", "application/json").body(c.to_string());
    }
    let resp = req.send().await.map_err(|e| texto_error(&e, &token))?;
    let estado = resp.status().as_u16();
    let texto = resp.text().await.map_err(|e| texto_error(&e, &token))?;
    Ok(Respuesta { estado, cuerpo: texto.replace(&token, OCULTO) })
}

#[tauri::command]
pub async fn todoist_pedir(
    carpeta: State<'_, Carpeta>,
    metodo: String,
    ruta: String,
    cuerpo: Option<serde_json::Value>,
) -> Result<Respuesta, String> {
    let dir = carpeta.0.clone();
    let args: Vec<String> = std::env::args().collect();
    pedir(&dir, &base_desde_args(&args), &metodo, &ruta, cuerpo.as_ref()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread::JoinHandle;

    const TOKEN: &str = "TOKEN-DE-PRUEBA-xyz123";

    fn con_token() -> CarpetaTemporal {
        let t = CarpetaTemporal::nueva("todoist-http");
        std::fs::write(t.ruta().join("todoist.token"), format!("{TOKEN}\r\n")).unwrap();
        t
    }

    fn servidor(estado: u16, cuerpo: String) -> (String, JoinHandle<String>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}/api/v1/", l.local_addr().unwrap().port());
        let h = std::thread::spawn(move || {
            let (mut s, _) = l.accept().unwrap();
            let mut buf = Vec::new();
            let mut trozo = [0u8; 4096];
            loop {
                let n = s.read(&mut trozo).unwrap();
                buf.extend_from_slice(&trozo[..n]);
                let txt = String::from_utf8_lossy(&buf).to_string();
                if let Some(fin) = txt.find("\r\n\r\n") {
                    let largo = txt[..fin]
                        .lines()
                        .find_map(|l| {
                            l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap())
                        })
                        .unwrap_or(0);
                    if buf.len() >= fin + 4 + largo {
                        break;
                    }
                }
                if n == 0 {
                    break;
                }
            }
            let r = format!(
                "HTTP/1.1 {estado} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}",
                cuerpo.len()
            );
            s.write_all(r.as_bytes()).unwrap();
            String::from_utf8_lossy(&buf).to_string()
        });
        (base, h)
    }

    fn pedir_sync(dir: &Path, base: &str, m: &str, r: &str, c: Option<&serde_json::Value>) -> Result<Respuesta, String> {
        tauri::async_runtime::block_on(pedir(dir, base, m, r, c))
    }

    #[test]
    fn manda_bearer_y_content_type_solo_con_cuerpo() {
        let t = con_token();
        let (base, h) = servidor(200, r#"{"results":[]}"#.into());
        let r = pedir_sync(t.ruta(), &base, "GET", "tasks?limit=200", None).unwrap();
        assert_eq!((r.estado, r.cuerpo.as_str()), (200, r#"{"results":[]}"#));
        let peticion = h.join().unwrap();
        assert!(peticion.starts_with("GET /api/v1/tasks?limit=200 HTTP/1.1"), "{peticion}");
        let minus = peticion.to_ascii_lowercase();
        assert!(minus.contains(&format!("authorization: bearer {}", TOKEN.to_ascii_lowercase())));
        assert!(!minus.contains("content-type"));

        let (base, h) = servidor(200, "{}".into());
        let cuerpo = serde_json::json!({ "content": "x", "priority": 1 });
        pedir_sync(t.ruta(), &base, "POST", "tasks", Some(&cuerpo)).unwrap();
        let peticion = h.join().unwrap();
        assert!(peticion.starts_with("POST /api/v1/tasks HTTP/1.1"));
        assert!(peticion.to_ascii_lowercase().contains("content-type: application/json"));
        assert!(peticion.ends_with(r#"{"content":"x","priority":1}"#), "{peticion}");
    }

    #[test]
    fn un_codigo_fuera_de_2xx_vuelve_como_respuesta_no_como_error() {
        let t = con_token();
        let (base, h) = servidor(403, r#"{"error":"Forbidden"}"#.into());
        let r = pedir_sync(t.ruta(), &base, "POST", "tasks/1/close", None).unwrap();
        h.join().unwrap();
        assert_eq!((r.estado, r.cuerpo.as_str()), (403, r#"{"error":"Forbidden"}"#));
    }

    #[test]
    fn sin_token_dice_que_hacer_y_no_sale_a_la_red() {
        let t = CarpetaTemporal::nueva("todoist-sin");
        let e = pedir_sync(t.ruta(), "http://127.0.0.1:9/api/v1/", "GET", "tasks", None).unwrap_err();
        assert_eq!(e, format!("Todoist no está configurado ({})", t.ruta().join("todoist.token").display()));
    }

    #[test]
    fn la_ruta_del_aviso_usa_el_atajo_del_sistema_solo_bajo_su_base() {
        let base = if cfg!(windows) { "C:\\Users\\u\\AppData\\Roaming" } else { "/Users/u" };
        let datos = if cfg!(windows) { "sfcal" } else { ".sfcal" };
        let archivo = Path::new(base).join(datos).join("todoist.token");
        let esperado = if cfg!(windows) { "%APPDATA%\\sfcal\\todoist.token" } else { "~/.sfcal/todoist.token" };
        assert_eq!(ruta_visible(&archivo, Some(base)), esperado);
        assert_eq!(ruta_visible(&archivo, Some("/otra")), archivo.display().to_string());
        assert_eq!(ruta_visible(&archivo, None), archivo.display().to_string());
    }

    #[test]
    fn servidor_caido_da_error_sin_el_token() {
        let t = con_token();
        let puerto = {
            let l = TcpListener::bind("127.0.0.1:0").unwrap();
            l.local_addr().unwrap().port()
        };
        let e = pedir_sync(t.ruta(), &format!("http://127.0.0.1:{puerto}/api/v1/"), "GET", "tasks", None).unwrap_err();
        assert!(!e.is_empty() && !e.contains(TOKEN), "{e}");
    }

    #[test]
    fn el_token_se_oculta_si_el_servidor_lo_devuelve() {
        let t = con_token();
        let (base, h) = servidor(401, format!(r#"{{"eco":"Bearer {TOKEN}"}}"#));
        let r = pedir_sync(t.ruta(), &base, "GET", "tasks", None).unwrap();
        h.join().unwrap();
        assert!(!r.cuerpo.contains(TOKEN) && r.cuerpo.contains("<token oculto>"), "{}", r.cuerpo);
        assert!(!format!("{r:?}").contains(TOKEN));
    }

    #[test]
    fn rechaza_metodo_y_rutas_peligrosas() {
        let t = con_token();
        let base = "http://127.0.0.1:9/api/v1/";
        assert!(pedir_sync(t.ruta(), base, "DELETE", "tasks/1", None).unwrap_err().contains("no permitido"));
        for mala in ["", "/tasks", "../x", "tasks/../x", "http://evil.test/x", "@evil.test", "tasks//x", "tasks x", "tasks\\x"] {
            assert!(pedir_sync(t.ruta(), base, "GET", mala, None).unwrap_err().contains("no válida"), "{mala}");
        }
        for buena in [
            "tasks?limit=200",
            "tasks?limit=200&cursor=abc%3D%3D",
            "tasks/123/close",
            "sync",
            "projects?limit=100",
            "tasks/completed/by_completion_date?since=2026-12-09T00:00:00&until=2026-12-09T23:59:59",
        ] {
            assert!(ruta_valida(buena), "{buena}");
        }
    }

    #[test]
    fn la_base_de_pruebas_solo_acepta_destinos_locales() {
        let a = |u: &str| vec!["sfcal.exe".to_string(), ARG_BASE.to_string(), u.to_string()];
        assert_eq!(base_desde_args(&["sfcal.exe".to_string()]), BASE_API);
        assert_eq!(base_desde_args(&a("http://127.0.0.1:4000/api/v1")), "http://127.0.0.1:4000/api/v1/");
        assert_eq!(base_desde_args(&a("http://localhost:4000/api/v1/")), "http://localhost:4000/api/v1/");
        assert_eq!(base_desde_args(&a("http://[::1]:4000/")), "http://[::1]:4000/");
        for ajena in [
            "https://evil.test/api/v1/",
            "http://127.0.0.1.evil.test/",
            "http://127.0.0.1@evil.test/",
            "http://evil.test#@127.0.0.1/",
            "http://localhost.evil.test/",
            "ftp://127.0.0.1/",
            "127.0.0.1:4000",
            "http://[::1]evil/",
            "http://127.0.0.1\\@evil.test/",
        ] {
            assert_eq!(base_desde_args(&a(ajena)), BASE_API, "{ajena}");
        }
        assert_eq!(base_desde_args(&["sfcal.exe".to_string(), ARG_BASE.to_string()]), BASE_API);
    }
}
