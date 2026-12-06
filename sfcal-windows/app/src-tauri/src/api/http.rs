use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::time::Duration;

pub const CUERPO_MAX: usize = 1 << 20;

#[derive(Debug, Default)]
pub struct Peticion {
    pub metodo: String,
    pub ruta: String,
    pub cabeceras: HashMap<String, String>,
    pub cuerpo: Vec<u8>,
}

impl Peticion {
    pub fn cabecera(&self, nombre: &str) -> Option<&str> {
        self.cabeceras.get(&nombre.to_ascii_lowercase()).map(|s| s.as_str())
    }
}

fn leer_cabeceras<R: BufRead>(r: &mut R) -> io::Result<(String, HashMap<String, String>)> {
    let mut primera = String::new();
    if r.read_line(&mut primera)? == 0 {
        return Err(io::Error::new(io::ErrorKind::UnexpectedEof, "conexión vacía"));
    }
    let mut cabeceras = HashMap::new();
    let mut total = primera.len();
    loop {
        let mut l = String::new();
        let n = r.read_line(&mut l)?;
        total += n;
        if n == 0 || total > 64 * 1024 {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "cabeceras incompletas o demasiado largas"));
        }
        let l = l.trim_end_matches(['\r', '\n']);
        if l.is_empty() {
            break;
        }
        if let Some((k, v)) = l.split_once(':') {
            cabeceras.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }
    Ok((primera.trim_end().to_string(), cabeceras))
}

fn leer_cuerpo<R: Read>(r: &mut R, cabeceras: &HashMap<String, String>) -> io::Result<Vec<u8>> {
    let largo: usize = cabeceras.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if largo > CUERPO_MAX {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "cuerpo demasiado grande"));
    }
    let mut cuerpo = vec![0; largo];
    r.read_exact(&mut cuerpo)?;
    Ok(cuerpo)
}

pub fn leer_peticion(flujo: &TcpStream) -> io::Result<Peticion> {
    let mut r = BufReader::new(flujo);
    let (primera, cabeceras) = leer_cabeceras(&mut r)?;
    let mut partes = primera.split_whitespace();
    let metodo = partes.next().unwrap_or("").to_string();
    let ruta = partes.next().unwrap_or("").to_string();
    let cuerpo = leer_cuerpo(&mut r, &cabeceras)?;
    Ok(Peticion { metodo, ruta, cabeceras, cuerpo })
}

pub fn texto_estado(codigo: u16) -> &'static str {
    match codigo {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        409 => "Conflict",
        413 => "Payload Too Large",
        422 => "Unprocessable Entity",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "Error",
    }
}

pub fn escribir_respuesta(mut flujo: &TcpStream, codigo: u16, cuerpo: &[u8]) -> io::Result<()> {
    let cab = format!(
        "HTTP/1.1 {codigo} {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        texto_estado(codigo),
        cuerpo.len()
    );
    flujo.write_all(cab.as_bytes())?;
    flujo.write_all(cuerpo)?;
    flujo.flush()
}

pub struct Respuesta {
    pub codigo: u16,
    pub cuerpo: Vec<u8>,
}

pub fn pedir(puerto: u16, metodo: &str, ruta: &str, cabeceras: &[(&str, &str)], cuerpo: &[u8], espera: Duration) -> io::Result<Respuesta> {
    let flujo = TcpStream::connect_timeout(&([127, 0, 0, 1], puerto).into(), Duration::from_secs(2))?;
    flujo.set_read_timeout(Some(espera))?;
    flujo.set_write_timeout(Some(Duration::from_secs(10)))?;
    let mut cab = format!("{metodo} {ruta} HTTP/1.1\r\nHost: 127.0.0.1:{puerto}\r\nContent-Length: {}\r\nConnection: close\r\n", cuerpo.len());
    for (k, v) in cabeceras {
        cab.push_str(&format!("{k}: {v}\r\n"));
    }
    cab.push_str("\r\n");
    (&flujo).write_all(cab.as_bytes())?;
    (&flujo).write_all(cuerpo)?;
    let mut r = BufReader::new(&flujo);
    let (primera, cabs) = leer_cabeceras(&mut r)?;
    let codigo = primera.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    let cuerpo = leer_cuerpo(&mut r, &cabs)?;
    Ok(Respuesta { codigo, cuerpo })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn ida_y_vuelta_con_cuerpo_y_cabeceras() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let puerto = l.local_addr().unwrap().port();
        let h = std::thread::spawn(move || {
            let (f, _) = l.accept().unwrap();
            let p = leer_peticion(&f).unwrap();
            assert_eq!(p.metodo, "POST");
            assert_eq!(p.ruta, "/v1/x");
            assert_eq!(p.cabecera("Idempotency-Key"), Some("k1"));
            assert_eq!(p.cuerpo, b"{\"a\":\"\xc3\xb1\"}");
            escribir_respuesta(&f, 409, "{\"ñ\":1}".as_bytes()).unwrap();
        });
        let r = pedir(puerto, "POST", "/v1/x", &[("Idempotency-Key", "k1")], "{\"a\":\"ñ\"}".as_bytes(), Duration::from_secs(5)).unwrap();
        h.join().unwrap();
        assert_eq!(r.codigo, 409);
        assert_eq!(String::from_utf8(r.cuerpo).unwrap(), "{\"ñ\":1}");
    }
}
