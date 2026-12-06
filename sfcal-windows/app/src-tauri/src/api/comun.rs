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
    let mut b = vec![0u8; n];
    getrandom::fill(&mut b).expect("sin fuente de azar del sistema");
    hex(&b)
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
    if let Some(dir) = destino.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let temporal = destino.with_extension(format!("tmp.{}", aleatorio_hex(3)));
    std::fs::write(&temporal, serde_json::to_vec_pretty(v).unwrap_or_default())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&temporal, std::fs::Permissions::from_mode(0o600));
    }
    std::fs::rename(&temporal, destino).inspect_err(|_| {
        let _ = std::fs::remove_file(&temporal);
    })
}

pub fn leer_json(ruta: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(ruta).ok()?).ok()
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
    fn hex_y_sha() {
        assert_eq!(sha256_hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assert_eq!(aleatorio_hex(32).len(), 64);
        assert_ne!(aleatorio_hex(16), aleatorio_hex(16));
    }
}
