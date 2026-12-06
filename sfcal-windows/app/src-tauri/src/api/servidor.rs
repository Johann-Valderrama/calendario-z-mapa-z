use super::http::{escribir_respuesta, leer_peticion};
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
                let (codigo, cuerpo) = match leer_peticion(&flujo) {
                    Ok(p) => n.atender(&p),
                    Err(e) => n.mal_formada(&e.to_string()),
                };
                let _ = escribir_respuesta(&flujo, codigo, cuerpo.to_string().as_bytes());
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::confirmaciones::Confirmaciones;
    use crate::api::credencial::Credencial;
    use crate::api::http::pedir;
    use crate::api::idempotencia::Idempotencia;
    use crate::api::nucleo::tests::Falso;
    use std::sync::Mutex;

    #[test]
    fn sirve_por_http_en_127_0_0_1() {
        let (l, puerto) = abrir().unwrap();
        let cred = Credencial::nueva(puerto, false, crate::api::comun::ahora_s());
        let token = cred.clientes[0].token.clone();
        let f = Falso { respuestas: Mutex::new(vec![Some(serde_json::json!({ "ok": { "version_contrato": "1.0" } }))]), cargas: Default::default() };
        let n = Nucleo::nuevo(std::env::temp_dir(), cred, Idempotencia::en_memoria(), Confirmaciones::en_memoria(), false, Box::new(f), false);
        servir(l, Arc::new(n));
        let r = pedir(puerto, "GET", "/v1", &[], b"", Duration::from_secs(5)).unwrap();
        assert_eq!(r.codigo, 200);
        let auth = format!("Bearer {token}");
        let r = pedir(puerto, "POST", "/v1/sfcal_estado", &[("Authorization", &auth)], b"{}", Duration::from_secs(5)).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&r.cuerpo).unwrap();
        assert_eq!((r.codigo, v["version_contrato"].as_str()), (200, Some("1.0")));
    }

    #[test]
    fn una_peticion_mal_formada_responde_con_id_de_correlacion_y_queda_en_el_registro() {
        use std::io::{Read, Write};
        let d = crate::almacen::prueba::CarpetaTemporal::nueva("servidor-mal");
        let (l, puerto) = abrir().unwrap();
        let cred = Credencial::nueva(puerto, false, crate::api::comun::ahora_s());
        let f = Falso { respuestas: Mutex::new(vec![]), cargas: Default::default() };
        let n = Nucleo::nuevo(d.ruta().to_path_buf(), cred, Idempotencia::en_memoria(), Confirmaciones::en_memoria(), false, Box::new(f), true);
        servir(l, Arc::new(n));
        let mut s = std::net::TcpStream::connect(("127.0.0.1", puerto)).unwrap();
        s.write_all(b"POST /v1/sfcal_estado HTTP/1.1\r\nContent-Length: 99999999\r\n\r\n").unwrap();
        let mut texto = String::new();
        s.read_to_string(&mut texto).unwrap();
        let cuerpo: serde_json::Value = serde_json::from_str(texto.split("\r\n\r\n").nth(1).unwrap()).unwrap();
        assert!(texto.starts_with("HTTP/1.1 400"));
        assert_eq!(cuerpo["error"]["codigo"], "PARAMETRO_INVALIDO");
        let id = cuerpo["id_correlacion"].as_str().unwrap().to_string();
        let registro = std::fs::read_to_string(d.ruta().join(crate::api::nucleo::REGISTRO)).unwrap();
        assert!(registro.contains(&id));
    }
}
