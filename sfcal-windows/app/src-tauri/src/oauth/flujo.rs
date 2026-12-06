use super::config::Endpoints;
use super::error::{limpiar, ErrorConectar};
use super::llave::Llave;
use sha2::{Digest, Sha256};
use std::error::Error as _;
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub const SCOPE: &str = "https://www.googleapis.com/auth/calendar";

pub struct Tokens {
    pub access_token: String,
    pub refresh_token: String,
}

const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

pub fn base64url(b: &[u8]) -> String {
    let mut s = String::with_capacity(b.len().div_ceil(3) * 4);
    for c in b.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..=c.len() {
            s.push(B64[(n >> (18 - 6 * i) & 63) as usize] as char);
        }
    }
    s
}

pub fn reto(verificador: &str) -> String {
    base64url(&Sha256::digest(verificador.as_bytes()))
}

fn azar(n: usize) -> Result<Vec<u8>, ErrorConectar> {
    let mut b = vec![0u8; n];
    getrandom::fill(&mut b).map_err(|e| ErrorConectar::new("google", format!("sin azar del sistema: {e}")))?;
    Ok(b)
}

pub fn pkce() -> Result<(String, String), ErrorConectar> {
    let v = base64url(&azar(32)?);
    let r = reto(&v);
    Ok((v, r))
}

pub fn url_autorizacion(auth: &str, client_id: &str, redirect: &str, reto: &str, estado: &str) -> String {
    let q = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", redirect)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPE)
        .append_pair("code_challenge", reto)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", estado)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .finish();
    format!("{auth}?{q}")
}

pub fn mapear_error_google(error: &str, extra: &str) -> ErrorConectar {
    let todo = format!("{error} {extra}");
    if todo.contains("client_user_mismatch") {
        ErrorConectar::new("otra-cuenta", "client_user_mismatch")
    } else if todo.contains("admin_policy_enforced") || todo.contains("org_internal") {
        ErrorConectar::new("empresa", limpiar(error, &[]))
    } else if error == "access_denied" {
        ErrorConectar::new("sin-permiso", "access_denied")
    } else if error == "invalid_client" || error == "unauthorized_client" || error == "deleted_client" {
        ErrorConectar::new("llave-invalida", limpiar(error, &[]))
    } else {
        ErrorConectar::new("google", limpiar(&todo, &[]).trim().to_string())
    }
}

enum Retorno {
    Codigo(String),
    Error(ErrorConectar),
}

fn interpretar(linea: &str, estado: &str) -> Option<Retorno> {
    let mut partes = linea.split_whitespace();
    if partes.next()? != "GET" {
        return None;
    }
    let u = url::Url::parse(&format!("http://127.0.0.1{}", partes.next()?)).ok()?;
    if u.path() != "/" {
        return None;
    }
    let p = |k: &str| u.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned());
    if p("state").as_deref() != Some(estado) {
        return None;
    }
    if let Some(e) = p("error") {
        let extra = format!("{} {}", p("error_subtype").unwrap_or_default(), p("error_description").unwrap_or_default());
        return Some(Retorno::Error(mapear_error_google(&e, &extra)));
    }
    p("code").filter(|c| !c.is_empty()).map(Retorno::Codigo)
}

fn primera_linea(s: &mut TcpStream) -> Option<String> {
    s.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut buf = Vec::new();
    let mut trozo = [0u8; 2048];
    while buf.len() < 16 * 1024 && !buf.windows(4).any(|w| w == b"\r\n\r\n") {
        match s.read(&mut trozo) {
            Ok(0) | Err(_) => break,
            Ok(n) => buf.extend_from_slice(&trozo[..n]),
        }
    }
    String::from_utf8_lossy(&buf).lines().next().map(str::to_string)
}

fn responder(s: &mut TcpStream, estado: &str, titulo: &str, texto: &str) {
    let html = format!(
        "<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\"><title>{nombre}</title></head>\
         <body style=\"font-family:Segoe UI,sans-serif;max-width:520px;margin:80px auto;text-align:center\">\
         <h2>{titulo}</h2><p>{texto}</p></body></html>",
        nombre = crate::marca::nombre()
    );
    let r = format!(
        "HTTP/1.1 {estado}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
        html.len()
    );
    let _ = s.write_all(r.as_bytes());
}

fn esperar_codigo(l: TcpListener, estado: &str, cancelar: &AtomicBool, limite: Duration) -> Result<String, ErrorConectar> {
    l.set_nonblocking(true).map_err(|e| ErrorConectar::new("google", format!("servidor local: {e}")))?;
    let fin = Instant::now() + limite;
    loop {
        if cancelar.load(Ordering::Relaxed) {
            return Err(ErrorConectar::new("cancelado", "cancelado"));
        }
        if Instant::now() > fin {
            return Err(ErrorConectar::new("tiempo", format!("{} minutos sin respuesta de Google", limite.as_secs() / 60)));
        }
        match l.accept() {
            Ok((mut s, _)) => {
                let _ = s.set_nonblocking(false);
                match primera_linea(&mut s).and_then(|linea| interpretar(&linea, estado)) {
                    Some(Retorno::Codigo(c)) => {
                        responder(&mut s, "200 OK", "Listo", &format!("Ya puedes cerrar esta pestaña y volver a {}.", crate::marca::nombre()));
                        return Ok(c);
                    }
                    Some(Retorno::Error(e)) => {
                        responder(&mut s, "200 OK", "No se dio el permiso", &format!("Vuelve a {} para ver qué hacer.", crate::marca::nombre()));
                        return Err(e);
                    }
                    None => responder(&mut s, "404 Not Found", crate::marca::nombre(), "Esta dirección no es la del permiso."),
                }
            }
            Err(e) if e.kind() == ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(40)),
            Err(e) => return Err(ErrorConectar::new("google", format!("servidor local: {e}"))),
        }
    }
}

pub fn texto_red(e: &reqwest::Error, secretos: &[&str]) -> String {
    let mut partes = vec![e.to_string()];
    let mut causa = e.source();
    while let Some(c) = causa {
        partes.push(c.to_string());
        causa = c.source();
    }
    limpiar(&partes.join(": "), secretos)
}

fn campo<'a>(v: &'a serde_json::Value, k: &str) -> Option<&'a str> {
    v.get(k).and_then(|x| x.as_str()).filter(|s| !s.is_empty())
}

async fn canjear(
    cliente: &reqwest::Client,
    ep: &Endpoints,
    llave: &Llave,
    code: &str,
    redirect: &str,
    verificador: &str,
) -> Result<Tokens, ErrorConectar> {
    let secretos = [llave.client_secret.as_str(), code, verificador];
    let cuerpo = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("code", code)
        .append_pair("client_id", &llave.client_id)
        .append_pair("client_secret", &llave.client_secret)
        .append_pair("redirect_uri", redirect)
        .append_pair("grant_type", "authorization_code")
        .append_pair("code_verifier", verificador)
        .finish();
    let resp = cliente
        .post(&ep.token)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(cuerpo)
        .send()
        .await
        .map_err(|e| ErrorConectar::new("sin-red", texto_red(&e, &secretos)))?;
    let estado = resp.status().as_u16();
    let texto = resp.text().await.map_err(|e| ErrorConectar::new("sin-red", texto_red(&e, &secretos)))?;
    let v: serde_json::Value = serde_json::from_str(&texto).unwrap_or(serde_json::Value::Null);
    let (Some(access), true) = (campo(&v, "access_token"), estado == 200) else {
        return Err(match campo(&v, "error") {
            Some(e) => {
                let m = mapear_error_google(e, campo(&v, "error_description").unwrap_or(""));
                if m.codigo == "google" {
                    ErrorConectar::new("google", limpiar(&format!("HTTP {estado}: {e}"), &secretos))
                } else {
                    m
                }
            }
            None => ErrorConectar::new("google", limpiar(&format!("HTTP {estado}"), &secretos)),
        });
    };
    let secretos_resp = [access, campo(&v, "refresh_token").unwrap_or("")];
    if let Some(scope) = campo(&v, "scope") {
        if !scope.split_whitespace().any(|s| s == SCOPE) {
            return Err(ErrorConectar::new("sin-calendario", limpiar(scope, &secretos_resp)));
        }
    }
    let Some(refresh) = campo(&v, "refresh_token") else {
        return Err(ErrorConectar::new("sin-refresh", "Google no devolvió el permiso permanente (refresh_token)"));
    };
    Ok(Tokens { access_token: access.to_string(), refresh_token: refresh.to_string() })
}

pub async fn calendario_primario(cliente: &reqwest::Client, ep: &Endpoints, access: &str) -> Result<String, ErrorConectar> {
    let resp = cliente
        .get(format!("{}calendars/primary", ep.api))
        .bearer_auth(access)
        .send()
        .await
        .map_err(|e| ErrorConectar::new("sin-red", texto_red(&e, &[access])))?;
    let estado = resp.status().as_u16();
    let texto = resp.text().await.map_err(|e| ErrorConectar::new("sin-red", texto_red(&e, &[access])))?;
    if estado == 200 {
        let v: serde_json::Value = serde_json::from_str(&texto).unwrap_or(serde_json::Value::Null);
        if let Some(id) = campo(&v, "id") {
            return Ok(id.to_string());
        }
        return Err(ErrorConectar::new("google", "el calendario principal no trae su id"));
    }
    let apagada = ["accessNotConfigured", "SERVICE_DISABLED", "has not been used", "is disabled"];
    if estado == 403 && apagada.iter().any(|m| texto.contains(m)) {
        return Err(ErrorConectar::new("api-apagada", "HTTP 403: la API de Google Calendar no está habilitada"));
    }
    Err(ErrorConectar::new("google", limpiar(&format!("HTTP {estado}: {texto}"), &[access])))
}

pub async fn conectar(
    cliente: &reqwest::Client,
    ep: &Endpoints,
    llave: &Llave,
    cancelar: Arc<AtomicBool>,
    limite: Duration,
    abrir: impl FnOnce(&str) -> Result<(), String>,
) -> Result<Tokens, ErrorConectar> {
    let l = TcpListener::bind("127.0.0.1:0").map_err(|e| ErrorConectar::new("google", format!("servidor local: {e}")))?;
    let puerto = l.local_addr().map_err(|e| ErrorConectar::new("google", format!("servidor local: {e}")))?.port();
    let redirect = format!("http://127.0.0.1:{puerto}");
    let (verificador, reto) = pkce()?;
    let estado: String = azar(16)?.iter().map(|b| format!("{b:02x}")).collect();
    abrir(&url_autorizacion(&ep.auth, &llave.client_id, &redirect, &reto, &estado))
        .map_err(|e| ErrorConectar::new("navegador", e))?;
    let code = tauri::async_runtime::spawn_blocking(move || esperar_codigo(l, &estado, &cancelar, limite))
        .await
        .map_err(|e| ErrorConectar::new("google", format!("espera interrumpida: {e}")))??;
    canjear(cliente, ep, llave, &code, &redirect, &verificador).await
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Mutex;
    use std::thread::JoinHandle;

    pub const SECRETO: &str = "FAKE-secreto-flujo-3a";
    pub const ACCESS: &str = "FAKE-access-flujo-3a";
    pub const REFRESH: &str = "FAKE-refresh-flujo-3a";

    #[test]
    fn pkce_vector_del_rfc_7636() {
        assert_eq!(reto("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        assert_eq!(base64url(&[3, 236, 255, 224, 193]), "A-z_4ME");
        let (v, r) = pkce().unwrap();
        assert_eq!(v.len(), 43);
        assert!(v.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
        assert_eq!(r, reto(&v));
        assert_ne!(pkce().unwrap().0, v);
    }

    #[test]
    fn url_con_todos_los_parametros() {
        let u = url_autorizacion("https://accounts.google.com/o/oauth2/auth", "id-1", "http://127.0.0.1:5000", "RETO", "EST");
        let p: HashMap<String, String> = url::Url::parse(&u).unwrap().query_pairs().into_owned().collect();
        assert!(u.starts_with("https://accounts.google.com/o/oauth2/auth?"));
        for (k, v) in [
            ("client_id", "id-1"),
            ("redirect_uri", "http://127.0.0.1:5000"),
            ("response_type", "code"),
            ("scope", SCOPE),
            ("code_challenge", "RETO"),
            ("code_challenge_method", "S256"),
            ("state", "EST"),
            ("access_type", "offline"),
            ("prompt", "consent"),
        ] {
            assert_eq!(p.get(k).map(String::as_str), Some(v), "{k}");
        }
        assert_eq!(p.len(), 9);
    }

    #[test]
    fn errores_de_google() {
        assert_eq!(mapear_error_google("access_denied", "").codigo, "sin-permiso");
        assert_eq!(mapear_error_google("client_user_mismatch", "").codigo, "otra-cuenta");
        assert_eq!(mapear_error_google("access_denied", "client_user_mismatch ").codigo, "otra-cuenta");
        assert_eq!(mapear_error_google("admin_policy_enforced", "").codigo, "empresa");
        assert_eq!(mapear_error_google("org_internal", "").codigo, "empresa");
        assert_eq!(mapear_error_google("invalid_client", "").codigo, "llave-invalida");
        assert_eq!(mapear_error_google("server_error", "algo").codigo, "google");
    }

    #[test]
    fn interpreta_el_retorno() {
        assert!(matches!(interpretar("GET /?state=E&code=C1&scope=x HTTP/1.1", "E"), Some(Retorno::Codigo(c)) if c == "C1"));
        assert!(interpretar("GET /?state=OTRO&code=C1 HTTP/1.1", "E").is_none(), "state ajeno se ignora");
        assert!(interpretar("GET /favicon.ico HTTP/1.1", "E").is_none());
        assert!(interpretar("POST /?state=E&code=C1 HTTP/1.1", "E").is_none());
        assert!(interpretar("GET /?state=E HTTP/1.1", "E").is_none());
        assert!(matches!(interpretar("GET /?state=E&error=access_denied HTTP/1.1", "E"), Some(Retorno::Error(e)) if e.codigo == "sin-permiso"));
    }

    pub struct Falso {
        pub base: String,
        pub retos: Arc<Mutex<HashMap<String, String>>>,
        pub peticiones: Arc<Mutex<Vec<String>>>,
        _hilo: JoinHandle<()>,
    }

    pub fn servidor_falso(api403: usize, scope: &'static str, con_refresh: bool) -> Falso {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}/", l.local_addr().unwrap().port());
        let retos: Arc<Mutex<HashMap<String, String>>> = Arc::default();
        let peticiones: Arc<Mutex<Vec<String>>> = Arc::default();
        let (r2, p2) = (retos.clone(), peticiones.clone());
        let hilo = std::thread::spawn(move || {
            let mut quedan403 = api403;
            for s in l.incoming() {
                let Ok(mut s) = s else { break };
                let mut buf = Vec::new();
                let mut trozo = [0u8; 4096];
                loop {
                    let n = s.read(&mut trozo).unwrap_or(0);
                    buf.extend_from_slice(&trozo[..n]);
                    let t = String::from_utf8_lossy(&buf).to_string();
                    if let Some(fin) = t.find("\r\n\r\n") {
                        let largo = t[..fin]
                            .lines()
                            .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap()))
                            .unwrap_or(0);
                        if buf.len() >= fin + 4 + largo {
                            break;
                        }
                    }
                    if n == 0 {
                        break;
                    }
                }
                let t = String::from_utf8_lossy(&buf).to_string();
                let linea = t.lines().next().unwrap_or("").to_string();
                p2.lock().unwrap().push(linea.clone());
                let cuerpo_req = t.split("\r\n\r\n").nth(1).unwrap_or("").to_string();
                let (estado, cuerpo) = if linea.starts_with("POST /token ") {
                    let f: HashMap<String, String> = url::form_urlencoded::parse(cuerpo_req.as_bytes()).into_owned().collect();
                    let reto_visto = r2.lock().unwrap().get(f.get("code").map(String::as_str).unwrap_or("")).cloned();
                    let ok = reto_visto.is_some()
                        && reto_visto == f.get("code_verifier").map(|v| reto(v))
                        && f.get("client_secret").map(String::as_str) == Some(SECRETO)
                        && f.get("grant_type").map(String::as_str) == Some("authorization_code")
                        && f.get("redirect_uri").is_some_and(|r| r.starts_with("http://127.0.0.1:"));
                    if ok {
                        let mut v = serde_json::json!({ "access_token": ACCESS, "expires_in": 3599, "scope": scope, "token_type": "Bearer" });
                        if con_refresh {
                            v["refresh_token"] = serde_json::json!(REFRESH);
                        }
                        (200, v.to_string())
                    } else {
                        (400, r#"{"error":"invalid_grant","error_description":"Bad Request"}"#.to_string())
                    }
                } else if linea.starts_with("GET /calendar/v3/calendars/primary ") {
                    if !t.contains(&format!("Bearer {ACCESS}")) {
                        (401, r#"{"error":{"code":401}}"#.to_string())
                    } else if quedan403 > 0 {
                        quedan403 -= 1;
                        (403, r#"{"error":{"code":403,"errors":[{"reason":"accessNotConfigured"}],"status":"PERMISSION_DENIED"}}"#.to_string())
                    } else {
                        (200, r#"{"id":"persona@ejemplo.test","summary":"persona@ejemplo.test"}"#.to_string())
                    }
                } else {
                    (404, "{}".to_string())
                };
                let r = format!(
                    "HTTP/1.1 {estado} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}",
                    cuerpo.len()
                );
                let _ = s.write_all(r.as_bytes());
            }
        });
        Falso { base, retos, peticiones, _hilo: hilo }
    }

    pub fn navegador(f: &Falso, extra: &'static str) -> impl FnOnce(&str) -> Result<(), String> {
        let retos = f.retos.clone();
        move |u: &str| {
            let p: HashMap<String, String> = url::Url::parse(u).unwrap().query_pairs().into_owned().collect();
            assert_eq!(p["code_challenge_method"], "S256");
            retos.lock().unwrap().insert("CODIGO-1".into(), p["code_challenge"].clone());
            let redirect = p["redirect_uri"].clone();
            let estado = p["state"].clone();
            std::thread::spawn(move || {
                let ir = |q: String| {
                    let hostport = redirect.trim_start_matches("http://").to_string();
                    let mut s = TcpStream::connect(&hostport).unwrap();
                    write!(s, "GET /?{q} HTTP/1.1\r\nHost: {hostport}\r\n\r\n").unwrap();
                    let mut r = String::new();
                    let _ = s.read_to_string(&mut r);
                    r
                };
                assert!(ir("state=AJENO&code=ROBADO".into()).starts_with("HTTP/1.1 404"));
                assert!(ir(format!("state={estado}&{extra}")).contains("charset=utf-8"));
            });
            Ok(())
        }
    }

    fn llave() -> Llave {
        Llave { client_id: "123-falso.apps.googleusercontent.com".into(), client_secret: SECRETO.into() }
    }

    fn ep(f: &Falso) -> Endpoints {
        super::super::config::endpoints(&["x".into(), "--google-base".into(), f.base.clone()])
    }

    fn correr(f: &Falso, extra: &'static str) -> Result<Tokens, ErrorConectar> {
        let c = reqwest::Client::new();
        tauri::async_runtime::block_on(conectar(&c, &ep(f), &llave(), Arc::default(), Duration::from_secs(20), navegador(f, extra)))
    }

    #[test]
    fn flujo_completo_con_pkce_verificado() {
        let f = servidor_falso(1, SCOPE, true);
        let t = correr(&f, "code=CODIGO-1&scope=x").unwrap_or_else(|e| panic!("{e:?}"));
        assert_eq!((t.access_token.as_str(), t.refresh_token.as_str()), (ACCESS, REFRESH));
        let c = reqwest::Client::new();
        let e = tauri::async_runtime::block_on(calendario_primario(&c, &ep(&f), ACCESS)).unwrap_err();
        assert_eq!(e.codigo, "api-apagada");
        let email = tauri::async_runtime::block_on(calendario_primario(&c, &ep(&f), ACCESS)).unwrap();
        assert_eq!(email, "persona@ejemplo.test");
        let pet = f.peticiones.lock().unwrap().clone();
        assert!(pet[0].starts_with("POST /token "), "{pet:?}");
    }

    #[test]
    fn un_verificador_que_no_corresponde_da_error_de_google() {
        let f = servidor_falso(0, SCOPE, true);
        let retos = f.retos.clone();
        let nav = navegador(&f, "code=CODIGO-1");
        let nav_malo = move |u: &str| {
            let r = nav(u);
            retos.lock().unwrap().insert("CODIGO-1".into(), "RETO-QUE-NO-ES".into());
            r
        };
        let c = reqwest::Client::new();
        let e = tauri::async_runtime::block_on(conectar(&c, &ep(&f), &llave(), Arc::default(), Duration::from_secs(20), nav_malo))
            .err()
            .unwrap();
        assert_eq!(e.codigo, "google");
        assert!(e.detalle.contains("invalid_grant") && !e.detalle.contains(SECRETO), "{e:?}");
    }

    #[test]
    fn errores_del_retorno_y_del_canje() {
        let f = servidor_falso(0, SCOPE, true);
        assert_eq!(correr(&f, "error=access_denied").err().unwrap().codigo, "sin-permiso");
        let f = servidor_falso(0, SCOPE, true);
        assert_eq!(correr(&f, "error=client_user_mismatch").err().unwrap().codigo, "otra-cuenta");
        let f = servidor_falso(0, "openid email", true);
        assert_eq!(correr(&f, "code=CODIGO-1").err().unwrap().codigo, "sin-calendario");
        let f = servidor_falso(0, SCOPE, false);
        assert_eq!(correr(&f, "code=CODIGO-1").err().unwrap().codigo, "sin-refresh");
    }

    #[test]
    fn cancelar_y_tiempo() {
        let c = reqwest::Client::new();
        let f = servidor_falso(0, SCOPE, true);
        let flag: Arc<AtomicBool> = Arc::default();
        let f2 = flag.clone();
        let e = tauri::async_runtime::block_on(conectar(&c, &ep(&f), &llave(), flag, Duration::from_secs(20), move |_| {
            f2.store(true, Ordering::Relaxed);
            Ok(())
        }))
        .err()
        .unwrap();
        assert_eq!(e.codigo, "cancelado");
        let e = tauri::async_runtime::block_on(conectar(&c, &ep(&f), &llave(), Arc::default(), Duration::from_millis(200), |_| Ok(())))
            .err()
            .unwrap();
        assert_eq!(e.codigo, "tiempo");
        let e = tauri::async_runtime::block_on(conectar(&c, &ep(&f), &llave(), Arc::default(), Duration::from_secs(1), |_| Err("x".into())))
            .err()
            .unwrap();
        assert_eq!(e.codigo, "navegador");
    }

    #[test]
    fn sin_red_no_filtra_secretos() {
        let puerto = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let ep = super::super::config::endpoints(&["x".into(), "--google-base".into(), format!("http://127.0.0.1:{puerto}/")]);
        let c = reqwest::Client::new();
        let e = tauri::async_runtime::block_on(calendario_primario(&c, &ep, ACCESS)).unwrap_err();
        assert_eq!(e.codigo, "sin-red");
        assert!(!e.detalle.contains(ACCESS));
    }
}
