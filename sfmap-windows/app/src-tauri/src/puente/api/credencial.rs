use super::comun::{aleatorio_hex, escribir_json_privado, leer_json};
use serde_json::{json, Value};
use std::path::Path;

pub const VIDA_S: u64 = 12 * 3600;
pub const ARCHIVO: &str = "api.json";

#[derive(Clone, Debug, PartialEq)]
pub struct Cliente {
    pub nombre: String,
    pub token: String,
    pub alcances: Vec<String>,
    pub vence: u64,
}

impl Cliente {
    pub fn puede(&self, alcance: &str) -> bool {
        self.alcances.iter().any(|a| a == alcance)
    }
}

#[derive(Clone, Debug)]
pub struct Credencial {
    pub puerto: u16,
    pub clientes: Vec<Cliente>,
}

impl Credencial {
    pub fn nueva(puerto: u16, ahora: u64) -> Self {
        Credencial {
            puerto,
            clientes: vec![Cliente { nombre: "mcp".into(), token: aleatorio_hex(32), alcances: vec!["leer".into(), "escribir".into()], vence: ahora + VIDA_S }],
        }
    }

    pub fn a_json(&self) -> Value {
        json!({
            "version": 1,
            "puerto": self.puerto,
            "clientes": self.clientes.iter().map(|c| json!({ "nombre": c.nombre, "token": c.token, "alcances": c.alcances, "vence": c.vence })).collect::<Vec<_>>(),
        })
    }

    pub fn escribir(&self, dir: &Path) -> std::io::Result<()> {
        escribir_json_privado(&dir.join(ARCHIVO), &self.a_json())
    }

    pub fn validar(&self, token: &str, ahora: u64) -> Option<&Cliente> {
        self.clientes.iter().find(|c| !token.is_empty() && iguales(c.token.as_bytes(), token.as_bytes()) && c.vence > ahora)
    }

    pub fn vencida(&self, ahora: u64) -> bool {
        self.clientes.iter().any(|c| c.vence <= ahora)
    }

    pub fn renovar(&mut self, ahora: u64) {
        for c in self.clientes.iter_mut() {
            c.token = aleatorio_hex(32);
            c.vence = ahora + VIDA_S;
        }
    }
}

fn iguales(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

pub struct Leida {
    pub puerto: u16,
    pub token: String,
}

pub fn leer_cliente(dir: &Path, nombre: &str) -> Option<Leida> {
    let v = leer_json(&dir.join(ARCHIVO))?;
    let puerto = u16::try_from(v.get("puerto")?.as_u64()?).ok()?;
    let c = v.get("clientes")?.as_array()?.iter().find(|c| c.get("nombre").and_then(Value::as_str) == Some(nombre))?;
    Some(Leida { puerto, token: c.get("token")?.as_str()?.to_string() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::puente::api::comun::prueba::CarpetaTemporal;

    #[test]
    fn un_cliente_mcp_con_leer_y_escribir_que_vence_a_las_12_h() {
        let c = Credencial::nueva(4321, 1000);
        let m = &c.clientes[0];
        assert_eq!((m.nombre.as_str(), m.alcances.clone(), m.vence), ("mcp", vec!["leer".to_string(), "escribir".to_string()], 1000 + 12 * 3600));
        assert!(!m.puede("borrar"));
        assert!(c.validar(&m.token, 1001).is_some());
        assert!(c.validar(&m.token, 1000 + VIDA_S).is_none());
        assert!(c.validar("otro", 1001).is_none());
        assert!(c.validar("", 1001).is_none());
    }

    #[test]
    fn renovar_cambia_el_token_y_api_json_se_lee() {
        let d = CarpetaTemporal::nueva("cred");
        let mut c = Credencial::nueva(5555, 0);
        let viejo = c.clientes[0].token.clone();
        assert!(c.vencida(VIDA_S));
        c.renovar(VIDA_S);
        assert_ne!(c.clientes[0].token, viejo);
        c.escribir(d.ruta()).unwrap();
        let l = leer_cliente(d.ruta(), "mcp").unwrap();
        assert_eq!((l.puerto, l.token.as_str()), (5555, c.clientes[0].token.as_str()));
        assert!(leer_cliente(d.ruta(), "otro").is_none());
    }

    #[cfg(windows)]
    #[test]
    fn api_json_en_windows_queda_solo_para_el_usuario_actual() {
        let d = CarpetaTemporal::nueva("cred-acl");
        Credencial::nueva(1, 0).escribir(d.ruta()).unwrap();
        let salida = std::process::Command::new("icacls").arg(d.ruta().join(ARCHIVO)).output().unwrap();
        let texto = String::from_utf8_lossy(&salida.stdout).to_string();
        let usuario = std::env::var("USERNAME").unwrap().to_lowercase();
        assert_eq!(texto.matches(":(").count(), 1, "{texto}");
        assert!(texto.to_lowercase().contains(&usuario), "{texto}");
        assert_eq!(leer_cliente(d.ruta(), "mcp").map(|l| l.puerto), Some(1));
        let restos: Vec<_> = std::fs::read_dir(d.ruta()).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().contains(".tmp.")).collect();
        assert!(restos.is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn api_json_en_mac_y_linux_nace_con_modo_0600() {
        use std::os::unix::fs::PermissionsExt;
        let d = CarpetaTemporal::nueva("cred-0600");
        Credencial::nueva(1, 0).escribir(d.ruta()).unwrap();
        let modo = std::fs::metadata(d.ruta().join(ARCHIVO)).unwrap().permissions().mode() & 0o777;
        assert_eq!(modo, 0o600);
    }
}
