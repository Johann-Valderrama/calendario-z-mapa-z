mod peticion;
mod sesion;

use crate::almacen::Carpeta;
use crate::oauth::config::{self, Endpoints};
use serde::Serialize;
use std::error::Error as _;
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::State;

pub use sesion::Sesiones as EstadoGoogle;

#[derive(Serialize, Debug)]
pub struct Respuesta {
    pub estado: u16,
    pub cuerpo: String,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct ErrorGoogle {
    pub tipo: &'static str,
    pub mensaje: String,
}

impl ErrorGoogle {
    pub fn new(tipo: &'static str, mensaje: impl Into<String>) -> Self {
        ErrorGoogle { tipo, mensaje: mensaje.into() }
    }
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

fn texto_red(e: &reqwest::Error) -> String {
    let mut partes = vec![e.to_string()];
    let mut causa = e.source();
    while let Some(c) = causa {
        partes.push(c.to_string());
        causa = c.source();
    }
    partes.join(": ")
}

pub struct Peticion<'a> {
    pub cuenta: &'a str,
    pub metodo: &'a str,
    pub ruta: &'a str,
    pub query: &'a [(String, String)],
    pub cuerpo: Option<&'a serde_json::Value>,
}

pub async fn pedir(
    http: &reqwest::Client,
    dir: &Path,
    ep: &Endpoints,
    de_prueba: bool,
    sesiones: &EstadoGoogle,
    p: Peticion<'_>,
) -> Result<Respuesta, ErrorGoogle> {
    let metodo = peticion::metodo(p.metodo).ok_or_else(|| {
        ErrorGoogle::new("peticion", format!("Método HTTP no permitido para Google: {:?}. Solo GET, POST, PATCH y DELETE.", p.metodo))
    })?;
    if !peticion::ruta_valida(p.ruta) {
        return Err(ErrorGoogle::new("peticion", format!("Ruta de Google no válida: {:?}.", p.ruta)));
    }
    if let Some((n, _)) = p.query.iter().find(|(n, _)| !peticion::nombre_valido(n)) {
        return Err(ErrorGoogle::new("peticion", format!("Parámetro de query no válido: {n:?}.")));
    }
    let acceso = sesion::token(http, dir, ep, de_prueba, sesiones, p.cuenta).await?;
    let mut url = format!("{}{}", ep.api, p.ruta);
    if !p.query.is_empty() {
        url = format!("{url}?{}", peticion::query(p.query));
    }
    let es_post = metodo == reqwest::Method::POST;
    let mut req = http.request(metodo, url).bearer_auth(&acceso);
    if let Some(c) = p.cuerpo {
        req = req.header("Content-Type", "application/json").body(c.to_string());
    } else if es_post {
        req = req.header("Content-Length", "0");
    }
    let resp = req.send().await.map_err(|e| ErrorGoogle::new("red", peticion::ocultar(&texto_red(&e), &[&acceso])))?;
    let estado = resp.status().as_u16();
    let texto = resp.text().await.map_err(|e| ErrorGoogle::new("red", peticion::ocultar(&texto_red(&e), &[&acceso])))?;
    Ok(Respuesta { estado, cuerpo: peticion::ocultar(&texto, &[&acceso]) })
}

#[tauri::command]
pub async fn google_pedir(
    carpeta: State<'_, Carpeta>,
    sesiones: State<'_, EstadoGoogle>,
    cuenta: String,
    metodo: String,
    ruta: String,
    query: Vec<(String, String)>,
    cuerpo: Option<serde_json::Value>,
) -> Result<Respuesta, ErrorGoogle> {
    let dir = carpeta.0.clone();
    let args: Vec<String> = std::env::args().collect();
    let ep = config::endpoints(&args);
    let de_prueba = ep != config::endpoints(&[]);
    let p = Peticion { cuenta: &cuenta, metodo: &metodo, ruta: &ruta, query: &query, cuerpo: cuerpo.as_ref() };
    pedir(cliente(), &dir, &ep, de_prueba, &sesiones, p).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};

    const SECRETO: &str = "FAKE-secreto-3b-no-es-real";
    const REFRESH: &str = "1//FAKE-refresh-3b-no-es-real";

    #[derive(Clone, Debug)]
    struct Recibida {
        inicio: String,
        cabeceras: String,
        cuerpo: String,
    }

    type Responder = Box<dyn Fn(&Recibida) -> (u16, String) + Send>;

    fn servidor(responder: Responder) -> (String, Arc<Mutex<Vec<Recibida>>>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}/", l.local_addr().unwrap().port());
        let registro = Arc::new(Mutex::new(Vec::new()));
        let r2 = registro.clone();
        std::thread::spawn(move || {
            for s in l.incoming() {
                let Ok(mut s) = s else { break };
                let mut buf = Vec::new();
                let mut trozo = [0u8; 4096];
                let rec = loop {
                    let n = s.read(&mut trozo).unwrap_or(0);
                    buf.extend_from_slice(&trozo[..n]);
                    let txt = String::from_utf8_lossy(&buf).to_string();
                    if let Some(fin) = txt.find("\r\n\r\n") {
                        let cab = txt[..fin].to_string();
                        let largo = cab
                            .lines()
                            .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap()))
                            .unwrap_or(0);
                        if buf.len() >= fin + 4 + largo || n == 0 {
                            let inicio = cab.lines().next().unwrap_or("").to_string();
                            break Recibida { inicio, cabeceras: cab.to_ascii_lowercase(), cuerpo: txt[fin + 4..].to_string() };
                        }
                    }
                    if n == 0 {
                        break Recibida { inicio: String::new(), cabeceras: String::new(), cuerpo: String::new() };
                    }
                };
                let (estado, cuerpo) = responder(&rec);
                r2.lock().unwrap().push(rec);
                let r = format!(
                    "HTTP/1.1 {estado} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}",
                    cuerpo.len()
                );
                let _ = s.write_all(r.as_bytes());
            }
        });
        (base, registro)
    }

    fn ep(base: &str) -> Endpoints {
        let args: Vec<String> = ["sfcal.exe", "--google-base", base].map(String::from).to_vec();
        config::endpoints(&args)
    }

    fn con_token(token_uri: &str) -> CarpetaTemporal {
        let t = CarpetaTemporal::nueva("google");
        let v = serde_json::json!({
            "client_id": "FAKE-id.apps.ejemplo.test", "client_secret": SECRETO, "refresh_token": REFRESH,
            "token_uri": token_uri, "account": "personal@ejemplo.test"
        });
        std::fs::write(t.ruta().join("token-personal.json"), v.to_string()).unwrap();
        t
    }

    fn get<'a>(cuenta: &'a str, ruta: &'a str, q: &'a [(String, String)]) -> Peticion<'a> {
        Peticion { cuenta, metodo: "GET", ruta, query: q, cuerpo: None }
    }

    fn correr<T>(f: impl std::future::Future<Output = T>) -> T {
        tauri::async_runtime::block_on(f)
    }

    fn google_falso(expira: f64) -> (String, Arc<Mutex<Vec<Recibida>>>) {
        let n = Arc::new(Mutex::new(0));
        servidor(Box::new(move |r| {
            if r.inicio.starts_with("POST /token ") {
                let mut k = n.lock().unwrap();
                *k += 1;
                (200, format!(r#"{{"access_token":"ya29.falso-{k}","expires_in":{expira},"token_type":"Bearer"}}"#))
            } else {
                (200, r#"{"items":[]}"#.to_string())
            }
        }))
    }

    #[test]
    fn refresca_con_el_cuerpo_del_original_y_manda_el_bearer() {
        let (base, reg) = google_falso(3600.0);
        let t = con_token("https://no-se-usa-en-prueba.test/token");
        let s = EstadoGoogle::default();
        let q = vec![("maxResults".to_string(), "100".to_string()), ("showHidden".to_string(), "false".to_string())];
        let r = correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, get("personal", "users/me/calendarList", &q))).unwrap();
        assert_eq!((r.estado, r.cuerpo.as_str()), (200, r#"{"items":[]}"#));
        let v = reg.lock().unwrap().clone();
        assert_eq!(v.len(), 2);
        assert!(v[0].inicio.starts_with("POST /token HTTP/1.1"), "{}", v[0].inicio);
        assert!(v[0].cabeceras.contains("content-type: application/x-www-form-urlencoded"));
        assert_eq!(
            v[0].cuerpo,
            format!("client_id=FAKE-id.apps.ejemplo.test&client_secret={SECRETO}&refresh_token={REFRESH}&grant_type=refresh_token")
        );
        assert_eq!(v[1].inicio, "GET /calendar/v3/users/me/calendarList?maxResults=100&showHidden=false HTTP/1.1");
        assert!(v[1].cabeceras.contains("authorization: bearer ya29.falso-1"));
        assert!(!v[1].cabeceras.contains("content-type"), "sin cuerpo no va Content-Type (C-6.4)");
    }

    #[test]
    fn reusa_el_token_mientras_le_quede_mas_de_un_minuto() {
        let (base, reg) = google_falso(61.0);
        let t = con_token("x");
        let s = EstadoGoogle::default();
        let e = ep(&base);
        let refrescos = || reg.lock().unwrap().iter().filter(|r| r.inicio.starts_with("POST /token")).count();
        correr(pedir(cliente(), t.ruta(), &e, true, &s, get("personal", "colors", &[]))).unwrap();
        correr(pedir(cliente(), t.ruta(), &e, true, &s, get("personal", "colors", &[]))).unwrap();
        assert_eq!(refrescos(), 1, "el segundo pedido reusa el token en memoria");
        std::thread::sleep(Duration::from_millis(1100));
        correr(pedir(cliente(), t.ruta(), &e, true, &s, get("personal", "colors", &[]))).unwrap();
        assert_eq!(refrescos(), 2, "a menos de 60 s del vencimiento se refresca antes de la llamada (C-5.9)");
        let ultima = reg.lock().unwrap().last().unwrap().clone();
        assert!(ultima.cabeceras.contains("authorization: bearer ya29.falso-2"));
        let (base, reg) = google_falso(60.0);
        let s = EstadoGoogle::default();
        for _ in 0..2 {
            correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, get("personal", "colors", &[]))).unwrap();
        }
        assert_eq!(reg.lock().unwrap().iter().filter(|r| r.inicio.starts_with("POST /token")).count(), 2);
    }

    #[test]
    fn error_de_refresco_es_el_texto_de_c_5_10_sin_secretos() {
        let largo = "x".repeat(400);
        let (base, reg) = servidor(Box::new(move |_| {
            (400, format!(r#"{{"error":"invalid_grant","eco":"{REFRESH} {SECRETO}","relleno":"{largo}"}}"#))
        }));
        let t = con_token("x");
        let s = EstadoGoogle::default();
        let e = correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, get("personal", "colors", &[]))).unwrap_err();
        assert_eq!(e.tipo, "auth");
        assert!(e.mensaje.starts_with(r#"refresh personal fallo (HTTP 400): {"error":"invalid_grant","eco":"<oculto> <oculto>""#), "{}", e.mensaje);
        let cola = e.mensaje.split_once("): ").unwrap().1;
        assert_eq!(cola.chars().count(), 160);
        assert!(!e.mensaje.contains(REFRESH) && !e.mensaje.contains(SECRETO));
        assert_eq!(reg.lock().unwrap().len(), 1, "sin token no se llama a la API");
        let (base, _) = servidor(Box::new(|_| (200, r#"{"access_token_mal":"ya29.secreto-de-200"}"#.into())));
        let e = correr(pedir(cliente(), t.ruta(), &ep(&base), true, &EstadoGoogle::default(), get("personal", "colors", &[]))).unwrap_err();
        assert_eq!(e.tipo, "respuesta");
        assert!(!e.mensaje.contains("ya29"));
    }

    #[test]
    fn sin_archivo_de_token_es_no_token_y_no_sale_a_la_red() {
        let t = con_token("x");
        let e = correr(pedir(cliente(), t.ruta(), &ep("http://127.0.0.1:9/"), true, &EstadoGoogle::default(), get("trabajo", "colors", &[])))
            .unwrap_err();
        assert_eq!(e, ErrorGoogle::new("sin-token", "trabajo"));
    }

    #[test]
    fn servidor_caido_da_error_de_red_sin_secretos() {
        let puerto = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let t = con_token("x");
        let e = correr(pedir(
            cliente(),
            t.ruta(),
            &ep(&format!("http://127.0.0.1:{puerto}/")),
            true,
            &EstadoGoogle::default(),
            get("personal", "colors", &[]),
        ))
        .unwrap_err();
        assert_eq!(e.tipo, "red");
        assert!(!e.mensaje.is_empty() && !e.mensaje.contains(SECRETO) && !e.mensaje.contains(REFRESH), "{}", e.mensaje);
    }

    #[test]
    fn el_access_token_se_oculta_si_la_api_lo_devuelve_y_los_4xx_vuelven_como_respuesta() {
        let (base, _) = servidor(Box::new(|r| {
            if r.inicio.starts_with("POST /token") {
                (200, r#"{"access_token":"ya29.eco-3b","expires_in":3600}"#.into())
            } else {
                (403, r#"{"error":{"message":"Bearer ya29.eco-3b rateLimitExceeded"}}"#.into())
            }
        }));
        let t = con_token("x");
        let r = correr(pedir(cliente(), t.ruta(), &ep(&base), true, &EstadoGoogle::default(), get("personal", "colors", &[]))).unwrap();
        assert_eq!(r.estado, 403);
        assert!(r.cuerpo.contains("<oculto>") && !r.cuerpo.contains("ya29.eco-3b"), "{}", r.cuerpo);
        assert!(!format!("{r:?}").contains("ya29.eco-3b"));
    }

    #[test]
    fn cuerpo_json_con_content_type_y_peticiones_rechazadas() {
        let (base, reg) = google_falso(3600.0);
        let t = con_token("x");
        let s = EstadoGoogle::default();
        let c = serde_json::json!({ "summary": "x" });
        let p = Peticion { cuenta: "personal", metodo: "PATCH", ruta: "calendars/a%40b/events/e1", query: &[], cuerpo: Some(&c) };
        correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, p)).unwrap();
        let v = reg.lock().unwrap().last().unwrap().clone();
        assert_eq!(v.inicio, "PATCH /calendar/v3/calendars/a%40b/events/e1 HTTP/1.1");
        assert!(v.cabeceras.contains("content-type: application/json"));
        assert_eq!(v.cuerpo, r#"{"summary":"x"}"#);
        let antes = reg.lock().unwrap().len();
        let mal = |m: &'static str, r: &'static str, q: Vec<(String, String)>| {
            let p = Peticion { cuenta: "personal", metodo: m, ruta: r, query: &q, cuerpo: None };
            correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, p)).unwrap_err().tipo
        };
        assert_eq!(mal("PUT", "colors", vec![]), "peticion");
        assert_eq!(mal("GET", "../x", vec![]), "peticion");
        assert_eq!(mal("GET", "colors", vec![("a&b".into(), "1".into())]), "peticion");
        assert_eq!(reg.lock().unwrap().len(), antes, "una petición rechazada no sale a la red");
    }

    #[test]
    fn un_post_sin_cuerpo_manda_content_length_cero() {
        let (base, reg) = google_falso(3600.0);
        let t = con_token("x");
        let s = EstadoGoogle::default();
        let q = [("destination".to_string(), "b%40c".to_string())];
        let p = Peticion { cuenta: "personal", metodo: "POST", ruta: "calendars/a%40b/events/e1/move", query: &q, cuerpo: None };
        correr(pedir(cliente(), t.ruta(), &ep(&base), true, &s, p)).unwrap();
        let v = reg.lock().unwrap().last().unwrap().clone();
        assert!(v.inicio.starts_with("POST /calendar/v3/calendars/a%40b/events/e1/move?"));
        assert!(v.cabeceras.contains("content-length: 0"), "{}", v.cabeceras);
        assert_eq!(v.cuerpo, "");
    }

    #[test]
    fn el_token_uri_del_archivo_solo_sin_base_de_prueba() {
        let t = con_token("https://otro.ejemplo.test/token");
        let archivo = crate::almacen::cuentas::descubrir(t.ruta()).remove(0).token;
        let real = config::endpoints(&[]);
        assert_eq!(sesion::uri_de_refresco(&real, false, &archivo), "https://otro.ejemplo.test/token");
        assert_eq!(sesion::uri_de_refresco(&ep("http://127.0.0.1:5/"), true, &archivo), "http://127.0.0.1:5/token");
        std::fs::write(t.ruta().join("token-personal.json"), r#"{"client_id":"a","client_secret":"bbbb","refresh_token":"cccc"}"#).unwrap();
        let archivo = crate::almacen::cuentas::descubrir(t.ruta()).remove(0).token;
        assert_eq!(sesion::uri_de_refresco(&real, false, &archivo), "https://oauth2.googleapis.com/token");
        let ajena: Vec<String> = ["sfcal.exe", "--google-base", "https://evil.test/"].map(String::from).to_vec();
        assert_eq!(config::endpoints(&ajena), real);
    }
}
