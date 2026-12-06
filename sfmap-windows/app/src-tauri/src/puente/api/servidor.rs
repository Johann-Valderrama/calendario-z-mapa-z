use super::http::{escribir_respuesta, leer_peticion, vaciar, Rechazo};
use super::nucleo::Nucleo;
use std::net::TcpListener;
use std::sync::Arc;
use std::time::Duration;

pub fn abrir() -> std::io::Result<(TcpListener, u16)> {
    let l = TcpListener::bind("127.0.0.1:0")?;
    let puerto = l.local_addr()?.port();
    Ok((l, puerto))
}

pub fn servir(l: TcpListener, nucleo: Arc<Nucleo>) {
    std::thread::spawn(move || {
        for flujo in l.incoming().flatten() {
            let n = nucleo.clone();
            std::thread::spawn(move || {
                let _ = flujo.set_read_timeout(Some(Duration::from_secs(15)));
                let leida = leer_peticion(&flujo);
                let grande = matches!(&leida, Err(Rechazo::Grande(_))) || matches!(&leida, Ok(p) if p.cabecera("transfer-encoding").is_some());
                let (codigo, cuerpo) = match leida {
                    Ok(p) => n.atender(&p),
                    Err(Rechazo::Mal(e)) => n.mal_formada(&e),
                    Err(Rechazo::Grande(p)) => n.demasiado_grande(&p),
                };
                let _ = escribir_respuesta(&flujo, codigo, cuerpo.to_string().as_bytes());
                if grande {
                    vaciar(&flujo);
                }
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::puente::api::comun::{ahora_s, prueba::CarpetaTemporal};
    use crate::puente::api::credencial::Credencial;
    use crate::puente::api::http::pedir;
    use crate::puente::api::idempotencia::Idempotencia;
    use crate::puente::api::nucleo::tests::Falso;
    use std::sync::Mutex;

    #[test]
    fn sirve_por_http_en_127_0_0_1_y_registra_sin_contenido() {
        let d = CarpetaTemporal::nueva("servidor");
        let (l, puerto) = abrir().unwrap();
        let cred = Credencial::nueva(puerto, ahora_s());
        let token = cred.clientes[0].token.clone();
        let f = Falso { respuestas: Mutex::new(vec![Some(serde_json::json!({ "ok": { "version_contrato": "1.0", "abierto": { "nombre": "Secreto" } } }))]), cargas: Default::default() };
        servir(l, Arc::new(Nucleo::nuevo(d.ruta().to_path_buf(), cred, Idempotencia::en_memoria(), Box::new(f), true)));
        let r = pedir(puerto, "GET", "/v1", &[], b"", Duration::from_secs(5)).unwrap();
        assert_eq!(r.codigo, 200);
        let auth = format!("Bearer {token}");
        let r = pedir(puerto, "POST", "/v1/sfmap_estado", &[("Authorization", &auth)], b"{}", Duration::from_secs(5)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert_eq!((r.codigo, v["version_contrato"].as_str()), (200, Some("1.0")));
        let registro = std::fs::read_to_string(d.ruta().join(crate::puente::api::nucleo::REGISTRO)).unwrap();
        assert!(registro.contains(v["id_correlacion"].as_str().unwrap()));
        assert!(!registro.contains("Secreto") && !registro.contains(&token));
    }

    #[test]
    fn un_cuerpo_de_mas_de_1_mib_por_http_sale_413_parametro_invalido_con_clave_y_la_ruta_desconocida_tambien_es_parametro_invalido() {
        let d = CarpetaTemporal::nueva("servidor-grande");
        let (l, puerto) = abrir().unwrap();
        let cred = Credencial::nueva(puerto, ahora_s());
        servir(l, Arc::new(Nucleo::nuevo(d.ruta().to_path_buf(), cred, Idempotencia::en_memoria(), Box::new(Falso { respuestas: Mutex::new(vec![]), cargas: Default::default() }), true)));
        let grande = vec![b'a'; crate::puente::api::http::CUERPO_MAX + 10];
        let r = pedir(puerto, "POST", "/v1/sfmap_crear", &[("Idempotency-Key", "k-http")], &grande, Duration::from_secs(10)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert_eq!((r.codigo, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str(), v["error"]["detalles"]["clave"].as_str()), (413, Some("PARAMETRO_INVALIDO"), Some("cuerpo"), Some("k-http")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().starts_with("No se escribió nada."));
        let r = pedir(puerto, "POST", "/v1/sfmap_crear", &[], &grande, Duration::from_secs(10)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert!(v["error"]["detalles"]["clave"].as_str().unwrap().starts_with("auto-"));
        let r = pedir(puerto, "POST", "/v1/sfmap_estado", &[], &grande, Duration::from_secs(10)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert!(v["error"]["detalles"]["clave"].is_null() && v["error"]["que_hacer"].as_str().unwrap().starts_with("Manda menos datos"));
        let justo = vec![b'a'; crate::puente::api::http::CUERPO_MAX];
        let r = pedir(puerto, "POST", "/v1/sfmap_estado", &[], &justo, Duration::from_secs(10)).unwrap();
        assert_eq!(r.codigo, 401);
        let r = pedir(puerto, "POST", "/v1/sfmap_estado", &[], &[justo, vec![b'a']].concat(), Duration::from_secs(10)).unwrap();
        assert_eq!(r.codigo, 413);
        let r = pedir(puerto, "GET", "/v1/no-existe", &[], b"", Duration::from_secs(5)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert_eq!((r.codigo, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str()), (404, Some("PARAMETRO_INVALIDO"), Some("ruta")));
    }

    #[test]
    fn por_http_un_cuerpo_troceado_y_una_consulta_salen_parametro_invalido_y_no_como_exito() {
        use std::io::{Read, Write};
        let d = CarpetaTemporal::nueva("servidor-troceado");
        let (l, puerto) = abrir().unwrap();
        let cred = Credencial::nueva(puerto, ahora_s());
        let auth = format!("Bearer {}", cred.clientes[0].token);
        servir(l, Arc::new(Nucleo::nuevo(d.ruta().to_path_buf(), cred, Idempotencia::en_memoria(), Box::new(Falso { respuestas: Mutex::new(vec![]), cargas: Default::default() }), false)));
        let mut s = std::net::TcpStream::connect(("127.0.0.1", puerto)).unwrap();
        write!(s, "POST /v1/sfmap_leer HTTP/1.1\r\nHost: x\r\nAuthorization: {auth}\r\nTransfer-Encoding: chunked\r\n\r\n11\r\n{{\"pagina\":\"otro\"}}\r\n0\r\n\r\n").unwrap();
        let mut texto = String::new();
        s.read_to_string(&mut texto).unwrap();
        assert!(texto.starts_with("HTTP/1.1 400") && texto.contains("\"campo\":\"cuerpo\""), "{texto}");
        let r = pedir(puerto, "POST", "/v1/sfmap_leer?pagina=otro", &[("Authorization", &auth)], b"{}", Duration::from_secs(5)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert_eq!((r.codigo, v["error"]["detalles"]["campo"].as_str()), (400, Some("ruta")));
    }
}
