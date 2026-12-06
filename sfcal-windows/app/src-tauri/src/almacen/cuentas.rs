use serde::{Deserialize, Serialize};
use std::fmt;
use std::fs;
use std::path::Path;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Cuenta {
    pub id: String,
    pub email: String,
}

#[derive(Deserialize)]
#[allow(dead_code)]
pub(crate) struct ArchivoToken {
    pub client_id: String,
    pub client_secret: String,
    pub refresh_token: String,
    pub token_uri: Option<String>,
    pub account: Option<String>,
}

impl fmt::Debug for ArchivoToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ArchivoToken").field("account", &self.account).finish_non_exhaustive()
    }
}

#[allow(dead_code)]
pub(crate) struct CuentaConToken {
    pub cuenta: Cuenta,
    pub token: ArchivoToken,
}

fn etiquetas(carpeta: &Path) -> Vec<String> {
    let Ok(entradas) = fs::read_dir(carpeta) else { return Vec::new() };
    let mut v: Vec<String> = entradas
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .filter(|n| n.starts_with("token-") && n.ends_with(".json") && n.len() >= "token-.json".len())
        .map(|n| n["token-".len()..n.len() - ".json".len()].to_string())
        .collect();
    v.sort_by(|a, b| match (a == "personal", b == "personal") {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.cmp(b),
    });
    v
}

pub(crate) fn descubrir(carpeta: &Path) -> Vec<CuentaConToken> {
    etiquetas(carpeta)
        .into_iter()
        .filter_map(|etiqueta| {
            let datos = fs::read(carpeta.join(format!("token-{etiqueta}.json"))).ok()?;
            let token: ArchivoToken = serde_json::from_slice(&datos).ok()?;
            let email = token.account.clone().unwrap_or_else(|| etiqueta.clone());
            Some(CuentaConToken { cuenta: Cuenta { id: etiqueta, email }, token })
        })
        .collect()
}

pub fn listar(carpeta: &Path) -> Vec<Cuenta> {
    descubrir(carpeta).into_iter().map(|c| c.cuenta).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::{generar_fixture, CarpetaTemporal};

    fn token(cuenta: Option<&str>) -> String {
        let mut v = serde_json::json!({
            "client_id": "FAKE-id", "client_secret": "FAKE-client-secret-no-es-real",
            "refresh_token": "FAKE-refresh-token-no-es-real", "otro_campo": 1
        });
        if let Some(c) = cuenta {
            v["account"] = serde_json::json!(c);
        }
        v.to_string()
    }

    #[test]
    fn orden_personal_primero_luego_alfabetico_y_omite_ilegibles() {
        let t = CarpetaTemporal::nueva("cuentas");
        generar_fixture(t.ruta());
        let r = t.ruta();
        fs::write(r.join("token-zeta.json"), token(Some("zeta@ejemplo.test"))).unwrap();
        fs::write(r.join("token-alfa.json"), token(None)).unwrap();
        fs::write(r.join("token-Beta.json"), token(Some("beta@ejemplo.test"))).unwrap();
        fs::write(r.join("token-roto.json"), "{no es json").unwrap();
        fs::write(r.join("token-vacio.json"), "").unwrap();
        fs::write(r.join("token-sin-secret.json"), r#"{"client_id":"a","refresh_token":"b"}"#).unwrap();
        fs::write(r.join("token-account-numero.json"), r#"{"client_id":"a","client_secret":"s","refresh_token":"b","account":5}"#).unwrap();
        fs::write(r.join("token-x.txt"), token(None)).unwrap();
        fs::write(r.join("otro.json"), token(None)).unwrap();
        fs::create_dir(r.join("token-carpeta.json")).unwrap();

        let cuentas = listar(r);
        let ids: Vec<&str> = cuentas.iter().map(|c| c.id.as_str()).collect();
        assert_eq!(ids, ["personal", "Beta", "alfa", "trabajo", "zeta"]);
        assert_eq!(cuentas[0].email, "personal@ejemplo.test");
        assert_eq!(cuentas[2].email, "alfa");
        println!("CUENTAS orden={ids:?}");

        let salida = serde_json::to_string(&cuentas).unwrap();
        for prohibido in ["client_secret", "refresh_token", "client_id", "FAKE-client-secret", "FAKE-refresh", "token_uri"] {
            assert!(!salida.contains(prohibido), "la salida serializada contiene «{prohibido}»: {salida}");
        }
        println!("CUENTAS salida serializada={salida}");

        let con_token = descubrir(r);
        assert_eq!(con_token[0].token.refresh_token, "FAKE-refresh-token-personal-no-es-real");
        assert!(!format!("{:?}", con_token[0].token).contains("FAKE-refresh"));
    }

    fn archivos_con_contenido(carpeta: &Path) -> Vec<(String, Vec<u8>)> {
        let mut v: Vec<(String, Vec<u8>)> = fs::read_dir(carpeta)
            .unwrap()
            .map(|e| {
                let e = e.unwrap();
                let contenido = if e.path().is_dir() { Vec::new() } else { fs::read(e.path()).unwrap() };
                (e.file_name().to_string_lossy().into_owned(), contenido)
            })
            .collect();
        v.sort();
        v
    }

    #[test]
    fn el_access_token_no_se_escribe_en_disco_al_refrescar() {
        use crate::google::{pedir, EstadoGoogle, Peticion};
        use crate::oauth::config;
        use std::io::{Read, Write};
        use std::net::TcpListener;

        const ACCESO_1: &str = "ya29.INVENTADO-c49-primero";
        const ACCESO_2: &str = "ya29.INVENTADO-c49-segundo";
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}/", listener.local_addr().unwrap().port());
        let refrescos = std::sync::Arc::new(std::sync::atomic::AtomicU32::new(0));
        let r2 = refrescos.clone();
        std::thread::spawn(move || {
            for s in listener.incoming() {
                let Ok(mut s) = s else { break };
                let mut recibido = Vec::new();
                let mut trozo = [0u8; 4096];
                let pedido = loop {
                    let n = s.read(&mut trozo).unwrap_or(0);
                    recibido.extend_from_slice(&trozo[..n]);
                    let texto = String::from_utf8_lossy(&recibido).to_string();
                    if let Some(fin) = texto.find("\r\n\r\n") {
                        let largo = texto[..fin]
                            .to_ascii_lowercase()
                            .lines()
                            .find_map(|l| l.strip_prefix("content-length:").and_then(|v| v.trim().parse::<usize>().ok()))
                            .unwrap_or(0);
                        if recibido.len() >= fin + 4 + largo {
                            break texto;
                        }
                    }
                    if n == 0 {
                        break texto;
                    }
                };
                let cuerpo = if pedido.starts_with("POST /token ") {
                    let k = r2.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    let acceso = if k == 0 { ACCESO_1 } else { ACCESO_2 };
                    format!(r#"{{"access_token":"{acceso}","expires_in":0,"token_type":"Bearer"}}"#)
                } else {
                    r#"{"items":[]}"#.to_string()
                };
                let r = format!("HTTP/1.1 200 X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}", cuerpo.len());
                let _ = s.write_all(r.as_bytes());
            }
        });

        let t = CarpetaTemporal::nueva("c49");
        generar_fixture(t.ruta());
        let antes = archivos_con_contenido(t.ruta());
        let mtimes_antes: Vec<_> = ["token-personal.json", "token-trabajo.json"].iter().map(|n| fs::metadata(t.ruta().join(n)).unwrap().modified().unwrap()).collect();

        let args: Vec<String> = ["sfcal.exe", "--google-base", &base].map(String::from).to_vec();
        let ep = config::endpoints(&args);
        let http = reqwest::Client::new();
        let sesiones = EstadoGoogle::default();
        for _ in 0..2 {
            let p = Peticion { cuenta: "personal", metodo: "GET", ruta: "colors", query: &[], cuerpo: None };
            let r = tauri::async_runtime::block_on(pedir(&http, t.ruta(), &ep, true, &sesiones, p)).unwrap();
            assert_eq!(r.estado, 200);
        }
        assert_eq!(refrescos.load(std::sync::atomic::Ordering::SeqCst), 2, "expires_in 0 obliga a refrescar en cada petición");

        let despues = archivos_con_contenido(t.ruta());
        assert_eq!(antes, despues, "ningún archivo de la carpeta de datos cambió, ni apareció uno nuevo");
        let mtimes_despues: Vec<_> = ["token-personal.json", "token-trabajo.json"].iter().map(|n| fs::metadata(t.ruta().join(n)).unwrap().modified().unwrap()).collect();
        assert_eq!(mtimes_antes, mtimes_despues, "el archivo de token no se reescribió tras refrescar");
        for (nombre, bytes) in &despues {
            let texto = String::from_utf8_lossy(bytes);
            assert!(!texto.contains("INVENTADO-c49"), "el access token está en disco: {nombre}");
        }
        println!("C-4.9 refrescos=2 archivos={} sin cambios ni access token", despues.len());
    }

    #[test]
    fn carpeta_inexistente_no_tiene_cuentas() {
        let t = CarpetaTemporal::nueva("cuentas-vacia");
        assert!(listar(&t.ruta().join("no-existe")).is_empty());
    }
}
