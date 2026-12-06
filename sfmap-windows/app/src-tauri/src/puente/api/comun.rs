use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn ahora_s() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn sha256_hex(texto: &str) -> String {
    hex(&Sha256::digest(texto.as_bytes()))
}

pub fn aleatorio_hex(n: usize) -> String {
    let mut s = String::new();
    while s.len() < n * 2 {
        s.push_str(&uuid::Uuid::new_v4().simple().to_string());
    }
    s.truncate(n * 2);
    s
}

pub fn canonico(v: &Value) -> String {
    match v {
        Value::Object(m) => {
            let mut claves: Vec<&String> = m.keys().collect();
            claves.sort();
            let partes: Vec<String> = claves.iter().map(|k| format!("{}:{}", Value::String((*k).clone()), canonico(&m[*k]))).collect();
            format!("{{{}}}", partes.join(","))
        }
        Value::Array(a) => format!("[{}]", a.iter().map(canonico).collect::<Vec<_>>().join(",")),
        otro => otro.to_string(),
    }
}

pub fn escribir_json(destino: &Path, v: &Value) -> std::io::Result<()> {
    escribir_atomico(destino, &serde_json::to_vec_pretty(v).unwrap_or_default())
}

pub fn escribir_json_privado(destino: &Path, v: &Value) -> std::io::Result<()> {
    escribir_con(destino, &serde_json::to_vec_pretty(v).unwrap_or_default(), true)
}

pub fn escribir_atomico(destino: &Path, datos: &[u8]) -> std::io::Result<()> {
    escribir_con(destino, datos, false)
}

#[cfg(windows)]
pub fn solo_el_usuario(ruta: &Path) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    let (Some(usuario), dominio) = (std::env::var_os("USERNAME"), std::env::var_os("USERDOMAIN")) else {
        return Err(std::io::Error::other("sin USERNAME para dejar el archivo solo al usuario"));
    };
    let cuenta = match dominio {
        Some(d) if !d.is_empty() => format!("{}\\{}", d.to_string_lossy(), usuario.to_string_lossy()),
        _ => usuario.to_string_lossy().into_owned(),
    };
    let estado = std::process::Command::new("icacls")
        .arg(ruta)
        .args(["/inheritance:r", "/grant:r"])
        .arg(format!("{cuenta}:(F)"))
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .creation_flags(0x0800_0000)
        .status()?;
    if !estado.success() {
        return Err(std::io::Error::other(format!("icacls salió con {estado}")));
    }
    Ok(())
}

fn crear_vacio(ruta: &Path) -> std::io::Result<std::fs::File> {
    let mut o = std::fs::OpenOptions::new();
    o.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut o, 0o600);
    o.open(ruta)
}

fn escribir_con(destino: &Path, datos: &[u8], privado: bool) -> std::io::Result<()> {
    use std::io::Write;
    if let Some(dir) = destino.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let temporal = destino.with_extension(format!("tmp.{}", aleatorio_hex(3)));
    let escrito = (|| {
        drop(crear_vacio(&temporal)?);
        #[cfg(windows)]
        if privado {
            solo_el_usuario(&temporal)?;
        }
        #[cfg(not(windows))]
        let _ = privado;
        std::fs::OpenOptions::new().write(true).truncate(true).open(&temporal)?.write_all(datos)?;
        std::fs::rename(&temporal, destino)
    })();
    if escrito.is_err() {
        let _ = std::fs::remove_file(&temporal);
    }
    escrito
}

pub fn leer_json(ruta: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(ruta).ok()?).ok()
}

pub fn semilla(cliente: &str, clave: &str) -> String {
    sha256_hex(&format!("{cliente}\n{clave}"))
}

pub fn parte_de_clave(semilla: &str) -> String {
    let n = u64::from_str_radix(semilla.get(..10).unwrap_or("0"), 16).unwrap_or(0);
    let mut s = String::new();
    let mut x = n;
    while x > 0 {
        s.insert(0, std::char::from_digit((x % 36) as u32, 36).unwrap_or('0'));
        x /= 36;
    }
    format!("{s:0>8}")
}

pub fn base36(mut x: u64) -> String {
    if x == 0 {
        return "0".into();
    }
    let mut s = String::new();
    while x > 0 {
        s.insert(0, std::char::from_digit((x % 36) as u32, 36).unwrap_or('0'));
        x /= 36;
    }
    s
}

#[cfg(test)]
pub mod prueba {
    use std::path::{Path, PathBuf};

    pub struct CarpetaTemporal(PathBuf);

    impl CarpetaTemporal {
        pub fn nueva(nombre: &str) -> Self {
            let d = std::env::temp_dir().join(format!("sfmap-6b-{nombre}-{}", super::aleatorio_hex(4)));
            std::fs::create_dir_all(&d).unwrap();
            CarpetaTemporal(d)
        }
        pub fn ruta(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for CarpetaTemporal {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn canonico_no_depende_del_orden() {
        assert_eq!(canonico(&json!({"b": 1, "a": [{"y": 2, "x": "ñ"}]})), canonico(&json!({"a": [{"x": "ñ", "y": 2}], "b": 1})));
        assert_ne!(canonico(&json!({"a": 1})), canonico(&json!({"a": "1"})));
    }

    #[test]
    fn hex_sha_y_azar() {
        assert_eq!(sha256_hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assert_eq!(aleatorio_hex(32).len(), 64);
        assert_ne!(aleatorio_hex(16), aleatorio_hex(16));
    }

    #[test]
    fn la_parte_de_la_clave_es_la_misma_que_calcula_la_interfaz() {
        let s = semilla("mcp", "k1");
        assert_eq!(s, sha256_hex("mcp\nk1"));
        assert_eq!(parte_de_clave(&"0".repeat(64)), "00000000");
        assert_eq!(parte_de_clave(&format!("{}{}", "ffffffffff", "0".repeat(54))), "e13wu1of");
        assert_eq!(parte_de_clave(&s).len(), 8);
        assert_eq!(base36(0), "0");
        assert_eq!(base36(35), "z");
        assert_eq!(base36(36), "10");
    }
}
