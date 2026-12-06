use tauri::async_runtime::block_on;
use super::{Codigo, Fallo, Puerta, Respuesta};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

const TOKEN_FALSO: &str = "tok-falso-6e-rust-41b2";
const ROTULO: &str = "%APPDATA%\\sfmap\\env";

#[derive(Clone, Debug, Default)]
struct Pedido {
    primera: String,
    cabeceras: Vec<(String, String)>,
    cuerpo: String,
}

fn servidor(codigo: u16, texto: &'static str) -> (String, Arc<Mutex<Vec<Pedido>>>) {
    servidor_con(codigo, String::new(), texto)
}

fn servidor_con(codigo: u16, extra: String, texto: &'static str) -> (String, Arc<Mutex<Vec<Pedido>>>) {
    let oyente = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://127.0.0.1:{}", oyente.local_addr().unwrap().port());
    let pedidos = Arc::new(Mutex::new(vec![]));
    let p2 = pedidos.clone();
    std::thread::spawn(move || {
        for c in oyente.incoming() {
            let Ok(mut c) = c else { continue };
            let mut buf = vec![];
            let mut trozo = [0u8; 4096];
            let fin = loop {
                let n = c.read(&mut trozo).unwrap_or(0);
                if n == 0 {
                    return;
                }
                buf.extend_from_slice(&trozo[..n]);
                if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                    break i + 4;
                }
            };
            let cabecera = String::from_utf8_lossy(&buf[..fin]).to_string();
            let mut lineas = cabecera.split("\r\n");
            let primera = lineas.next().unwrap().to_string();
            let mut cabeceras = vec![];
            let mut largo = 0usize;
            for l in lineas {
                if let Some((k, v)) = l.split_once(':') {
                    let k = k.to_lowercase();
                    if k == "content-length" {
                        largo = v.trim().parse().unwrap_or(0);
                    }
                    cabeceras.push((k, v.trim().to_string()));
                }
            }
            while buf.len() < fin + largo {
                let n = c.read(&mut trozo).unwrap_or(0);
                if n == 0 {
                    break;
                }
                buf.extend_from_slice(&trozo[..n]);
            }
            let auth = cabeceras.iter().find(|(k, _)| k == "authorization").map(|(_, v)| v.clone()).unwrap_or_default();
            p2.lock().unwrap().push(Pedido { primera, cabeceras, cuerpo: String::from_utf8_lossy(&buf[fin..]).to_string() });
            let texto = texto.replace("{auth}", &auth);
            let _ = write!(c, "HTTP/1.1 {codigo} X\r\n{extra}Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{texto}", texto.len());
        }
    });
    (base, pedidos)
}

fn cabecera<'a>(p: &'a Pedido, n: &str) -> Option<&'a str> {
    p.cabeceras.iter().find(|(k, _)| k == n).map(|(_, v)| v.as_str())
}

#[test]
fn post_con_bearer_y_cuerpo_tal_cual() {
    let (base, pedidos) = servidor(200, r#"{"ok":true,"diff":{"added":1}}"#);
    let puerta = Puerta::nueva(Some(base), Some(TOKEN_FALSO.into()), ROTULO.into());
    let cuerpo = r#"{"spec":{"nodes":[]},"regionId":"r1","theme":"claro"}"#.to_string();
    let r = block_on(puerta.recompilar("pag-1", cuerpo.clone())).unwrap();
    assert_eq!(r, Respuesta { status: 200, cuerpo: r#"{"ok":true,"diff":{"added":1}}"#.into() });
    let p = pedidos.lock().unwrap()[0].clone();
    assert_eq!(p.primera, "POST /api/canvas/pages/pag-1/region HTTP/1.1");
    assert_eq!(cabecera(&p, "authorization"), Some(format!("Bearer {TOKEN_FALSO}").as_str()));
    assert_eq!(cabecera(&p, "content-type"), Some("application/json"));
    assert_eq!(p.cuerpo, cuerpo);
}

#[test]
fn sigue_la_redireccion_y_no_lleva_el_bearer_a_otro_anfitrion() {
    let (destino, recibidos) = servidor(200, r#"{"ok":true}"#);
    let (base, pedidos) = servidor_con(307, format!("Location: {destino}/api/canvas/pages/p/region\r\n"), "");
    let puerta = Puerta::nueva(Some(base), Some(TOKEN_FALSO.into()), ROTULO.into());
    let r = block_on(puerta.recompilar("p", "{}".into())).unwrap();
    assert_eq!(r, Respuesta { status: 200, cuerpo: r#"{"ok":true}"#.into() });
    assert_eq!(cabecera(&pedidos.lock().unwrap()[0], "authorization"), Some(format!("Bearer {TOKEN_FALSO}").as_str()));
    let llegado = recibidos.lock().unwrap()[0].clone();
    assert_eq!(llegado.primera, "POST /api/canvas/pages/p/region HTTP/1.1");
    assert_eq!(llegado.cuerpo, "{}");
    assert_eq!(cabecera(&llegado, "authorization"), None);
}

#[test]
fn un_rechazo_vuelve_con_su_codigo_y_sin_el_token() {
    let (base, _) = servidor(500, "repito {auth}");
    let puerta = Puerta::nueva(Some(base), Some(TOKEN_FALSO.into()), ROTULO.into());
    let r = block_on(puerta.recompilar("p", "{}".into())).unwrap();
    assert_eq!(r, Respuesta { status: 500, cuerpo: "repito Bearer ***".into() });
}

#[test]
fn sin_token_no_sale_ninguna_peticion() {
    let (base, pedidos) = servidor(200, "{}");
    for token in [None, Some(String::new())] {
        let puerta = Puerta::nueva(Some(base.clone()), token, ROTULO.into());
        let f = block_on(puerta.recompilar("p", "{}".into())).unwrap_err();
        assert_eq!(f, Fallo { codigo: Codigo::SinToken, mensaje: ROTULO.into() });
    }
    assert!(pedidos.lock().unwrap().is_empty());
}

#[test]
fn servidor_apagado_dice_la_base_y_nunca_el_token() {
    let base = {
        let o = TcpListener::bind("127.0.0.1:0").unwrap();
        format!("http://127.0.0.1:{}", o.local_addr().unwrap().port())
    };
    let puerta = Puerta::nueva(Some(base.clone()), Some(TOKEN_FALSO.into()), ROTULO.into());
    let f = block_on(puerta.recompilar("p", "{}".into())).unwrap_err();
    assert_eq!(f, Fallo { codigo: Codigo::NoResponde, mensaje: base });
    assert!(!format!("{f:?}").contains(TOKEN_FALSO));
}

#[test]
fn base_por_defecto_y_forma_del_fallo_para_la_web() {
    let puerta = Puerta::nueva(None, None, ROTULO.into());
    let f = block_on(puerta.recompilar("p", "{}".into())).unwrap_err();
    assert_eq!(serde_json::to_value(&f).unwrap(), serde_json::json!({ "codigo": "sin_token", "mensaje": ROTULO }));
    let puerta = Puerta::nueva(Some(String::new()), Some(TOKEN_FALSO.into()), ROTULO.into());
    assert_eq!(puerta.base, "http://localhost:3000");
}
