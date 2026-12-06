use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::time::Duration;

pub const CUERPO_MAX: usize = 1 << 20;
pub const RESPUESTA_MAX: usize = 1 << 20;

#[derive(Debug)]
pub struct RespuestaGrande(pub usize);

impl std::fmt::Display for RespuestaGrande {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "respuesta de {} bytes", self.0)
    }
}

impl std::error::Error for RespuestaGrande {}

pub fn respuesta_grande(e: &io::Error) -> Option<usize> {
    e.get_ref().and_then(|x| x.downcast_ref::<RespuestaGrande>()).map(|g| g.0)
}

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

fn leer_cuerpo<R: Read>(r: &mut R, cabeceras: &HashMap<String, String>, maximo: usize) -> io::Result<Vec<u8>> {
    let largo: usize = cabeceras.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if largo > maximo {
        return Err(io::Error::other(RespuestaGrande(largo)));
    }
    let mut cuerpo = vec![0; largo];
    r.read_exact(&mut cuerpo)?;
    Ok(cuerpo)
}

pub enum Rechazo {
    Mal(String),
    Grande(Peticion),
}

pub fn leer_peticion(flujo: &TcpStream) -> Result<Peticion, Rechazo> {
    let mal = |e: io::Error| Rechazo::Mal(e.to_string());
    let mut r = BufReader::new(flujo);
    let (primera, cabeceras) = leer_cabeceras(&mut r).map_err(mal)?;
    let mut partes = primera.split_whitespace();
    let metodo = partes.next().unwrap_or("").to_string();
    let ruta = partes.next().unwrap_or("").to_string();
    let largo: usize = cabeceras.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if largo > CUERPO_MAX {
        return Err(Rechazo::Grande(Peticion { metodo, ruta, cabeceras, cuerpo: Vec::new() }));
    }
    let cuerpo = leer_cuerpo(&mut r, &cabeceras, CUERPO_MAX).map_err(mal)?;
    Ok(Peticion { metodo, ruta, cabeceras, cuerpo })
}

pub fn vaciar(mut flujo: &TcpStream) {
    let _ = flujo.shutdown(std::net::Shutdown::Write);
    let _ = flujo.set_read_timeout(Some(Duration::from_secs(2)));
    let mut resto = [0u8; 16 * 1024];
    let mut leidos = 0usize;
    while leidos < 8 * CUERPO_MAX {
        match flujo.read(&mut resto) {
            Ok(0) | Err(_) => break,
            Ok(n) => leidos += n,
        }
    }
}

fn texto_estado(codigo: u16) -> &'static str {
    match codigo {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        409 => "Conflict",
        413 => "Payload Too Large",
        422 => "Unprocessable Entity",
        423 => "Locked",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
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
    pedir_marcando(puerto, metodo, ruta, cabeceras, cuerpo, espera, &mut false)
}

pub fn pedir_marcando(puerto: u16, metodo: &str, ruta: &str, cabeceras: &[(&str, &str)], cuerpo: &[u8], espera: Duration, enviada: &mut bool) -> io::Result<Respuesta> {
    if cabeceras.iter().any(|(k, v)| k.contains(['\r', '\n']) || v.contains(['\r', '\n'])) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "cabecera con salto de línea"));
    }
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
    *enviada = true;
    let mut r = BufReader::new(&flujo);
    let (primera, cabs) = leer_cabeceras(&mut r)?;
    let codigo = primera.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    let cuerpo = leer_cuerpo(&mut r, &cabs, RESPUESTA_MAX)?;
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
            let p = leer_peticion(&f).ok().unwrap();
            assert_eq!((p.metodo.as_str(), p.ruta.as_str(), p.cabecera("Idempotency-Key")), ("POST", "/v1/x", Some("k1")));
            assert_eq!(p.cuerpo, "{\"a\":\"ñ\"}".as_bytes());
            escribir_respuesta(&f, 409, "{\"ñ\":1}".as_bytes()).unwrap();
        });
        let r = pedir(puerto, "POST", "/v1/x", &[("Idempotency-Key", "k1")], "{\"a\":\"ñ\"}".as_bytes(), Duration::from_secs(5)).unwrap();
        h.join().unwrap();
        assert_eq!(r.codigo, 409);
        assert_eq!(String::from_utf8(r.cuerpo).unwrap(), "{\"ñ\":1}");
    }
}
