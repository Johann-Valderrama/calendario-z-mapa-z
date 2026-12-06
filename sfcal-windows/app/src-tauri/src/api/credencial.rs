use super::comun::{aleatorio_hex, escribir_json, leer_json};
use serde_json::{json, Value};
use std::path::Path;

pub const VIDA_S: u64 = 12 * 3600;
pub const ARCHIVO: &str = "api.json";
const AJUSTES: &str = "api-ajustes.json";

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

fn alcances(borrar: bool) -> Vec<String> {
    let mut a = vec!["leer".to_string(), "escribir".to_string()];
    if borrar {
        a.push("borrar".into());
    }
    a
}

impl Credencial {
    pub fn nueva(puerto: u16, borrar: bool, ahora: u64) -> Self {
        Credencial {
            puerto,
            clientes: vec![Cliente { nombre: "mcp".into(), token: aleatorio_hex(32), alcances: alcances(borrar), vence: ahora + VIDA_S }],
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
        escribir_json(&dir.join(ARCHIVO), &self.a_json())
    }

    pub fn validar(&self, token: &str, ahora: u64) -> Option<&Cliente> {
        self.clientes.iter().find(|c| !token.is_empty() && iguales(c.token.as_bytes(), token.as_bytes()) && c.vence > ahora)
    }

    pub fn fijar_borrar(&mut self, borrar: bool) {
        for c in self.clientes.iter_mut().filter(|c| c.nombre == "mcp") {
            c.alcances = alcances(borrar);
        }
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

pub fn leer_permitir_borrar(dir: &Path) -> bool {
    leer_json(&dir.join(AJUSTES)).and_then(|v| v.get("permitir_borrar").and_then(Value::as_bool)).unwrap_or(false)
}

pub fn guardar_permitir_borrar(dir: &Path, valor: bool) -> std::io::Result<()> {
    escribir_json(&dir.join(AJUSTES), &json!({ "permitir_borrar": valor }))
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
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn por_defecto_un_cliente_mcp_sin_borrar_que_vence_a_las_12_h() {
        let c = Credencial::nueva(4321, false, 1000);
        assert_eq!(c.clientes.len(), 1);
        let m = &c.clientes[0];
        assert_eq!((m.nombre.as_str(), m.alcances.clone(), m.vence), ("mcp", vec!["leer".to_string(), "escribir".to_string()], 1000 + 12 * 3600));
        assert_eq!(m.token.len(), 64);
        assert!(c.validar(&m.token, 1001).is_some());
        assert!(c.validar(&m.token, 1000 + 12 * 3600).is_none());
        assert!(c.validar("otro", 1001).is_none());
        assert!(c.validar("", 1001).is_none());
    }

    #[test]
    fn el_interruptor_agrega_y_quita_borrar_y_renovar_cambia_el_token() {
        let mut c = Credencial::nueva(1, false, 0);
        c.fijar_borrar(true);
        assert!(c.clientes[0].puede("borrar"));
        c.fijar_borrar(false);
        assert!(!c.clientes[0].puede("borrar") && c.clientes[0].puede("escribir"));
        let viejo = c.clientes[0].token.clone();
        assert!(c.vencida(VIDA_S));
        c.renovar(VIDA_S);
        assert_ne!(c.clientes[0].token, viejo);
        assert!(!c.vencida(VIDA_S + 1));
    }

    #[test]
    fn escribe_y_lee_api_json_y_el_ajuste_de_borrar() {
        let d = CarpetaTemporal::nueva("api");
        let c = Credencial::nueva(5555, true, 0);
        c.escribir(d.ruta()).unwrap();
        let l = leer_cliente(d.ruta(), "mcp").unwrap();
        assert_eq!((l.puerto, l.token.as_str()), (5555, c.clientes[0].token.as_str()));
        assert!(leer_cliente(d.ruta(), "otro").is_none());
        assert!(!leer_permitir_borrar(d.ruta()));
        guardar_permitir_borrar(d.ruta(), true).unwrap();
        assert!(leer_permitir_borrar(d.ruta()));
        let texto = std::fs::read_to_string(d.ruta().join(ARCHIVO)).unwrap();
        assert!(texto.contains("\"alcances\"") && !texto.contains("google") && !texto.contains("todoist"));
    }
}
