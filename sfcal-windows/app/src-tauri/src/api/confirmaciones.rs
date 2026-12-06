use super::comun::{aleatorio_hex, escribir_json, leer_json};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;

pub const VIDA_S: u64 = 5 * 60;
const GUARDAR_S: u64 = 24 * 3600;
pub const ARCHIVO: &str = "api-confirmaciones.json";

#[derive(Clone, Debug)]
struct Token {
    cliente: String,
    tipo: String,
    id: String,
    version: String,
    vence: u64,
    resultado: Option<Value>,
}

#[derive(Debug, PartialEq)]
pub enum Validacion {
    Valido { version: String },
    Usado(Value),
    Requerida,
    Vencida,
}

pub struct Confirmaciones {
    tokens: HashMap<String, Token>,
    ruta: Option<PathBuf>,
}

impl Confirmaciones {
    pub fn en_memoria() -> Self {
        Confirmaciones { tokens: HashMap::new(), ruta: None }
    }

    pub fn cargar(ruta: PathBuf) -> Self {
        let mut tokens = HashMap::new();
        if let Some(Value::Object(m)) = leer_json(&ruta).and_then(|v| v.get("tokens").cloned()) {
            for (t, v) in m {
                let s = |k: &str| v.get(k).and_then(Value::as_str).map(String::from);
                let (Some(cliente), Some(tipo), Some(id), Some(version), Some(vence)) = (s("cliente"), s("tipo"), s("id"), s("version"), v.get("vence").and_then(Value::as_u64)) else {
                    continue;
                };
                let resultado = v.get("resultado").filter(|r| !r.is_null()).cloned();
                tokens.insert(t, Token { cliente, tipo, id, version, vence, resultado });
            }
        }
        Confirmaciones { tokens, ruta: Some(ruta) }
    }

    fn podar(&mut self, ahora: u64) {
        self.tokens.retain(|_, t| t.vence + GUARDAR_S > ahora);
    }

    fn guardar(&self) {
        let Some(ruta) = &self.ruta else { return };
        let m: serde_json::Map<String, Value> = self
            .tokens
            .iter()
            .map(|(k, t)| (k.clone(), json!({ "cliente": t.cliente, "tipo": t.tipo, "id": t.id, "version": t.version, "vence": t.vence, "resultado": t.resultado })))
            .collect();
        let _ = escribir_json(ruta, &json!({ "tokens": m }));
    }

    pub fn emitir(&mut self, cliente: &str, tipo: &str, id: &str, version: &str, ahora: u64) -> String {
        self.podar(ahora);
        let token = format!("conf-{}", aleatorio_hex(16));
        self.tokens.insert(token.clone(), Token { cliente: cliente.into(), tipo: tipo.into(), id: id.into(), version: version.into(), vence: ahora + VIDA_S, resultado: None });
        self.guardar();
        token
    }

    pub fn validar(&mut self, token: &str, cliente: &str, tipo: &str, id: &str, ahora: u64) -> Validacion {
        self.podar(ahora);
        let Some(t) = self.tokens.get(token).filter(|t| t.cliente == cliente) else { return Validacion::Requerida };
        if t.tipo != tipo || t.id != id {
            return Validacion::Vencida;
        }
        if let Some(r) = &t.resultado {
            return Validacion::Usado(r.clone());
        }
        if t.vence <= ahora {
            return Validacion::Vencida;
        }
        Validacion::Valido { version: t.version.clone() }
    }

    pub fn gastar(&mut self, token: &str, resultado: Value) {
        if let Some(t) = self.tokens.get_mut(token) {
            t.resultado = Some(resultado);
            self.guardar();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn un_solo_uso_ligado_al_id_y_al_cliente_y_vence_a_los_5_min() {
        let mut c = Confirmaciones::en_memoria();
        let t = c.emitir("mcp", "evento", "e1", "\"etag1\"", 1000);
        assert_eq!(c.validar(&t, "mcp", "evento", "e1", 1001), Validacion::Valido { version: "\"etag1\"".into() });
        assert_eq!(c.validar(&t, "mcp", "evento", "e2", 1001), Validacion::Vencida);
        assert_eq!(c.validar(&t, "otro", "evento", "e1", 1001), Validacion::Requerida);
        assert_eq!(c.validar("conf-inventado", "mcp", "evento", "e1", 1001), Validacion::Requerida);
        assert_eq!(c.validar(&t, "mcp", "evento", "e1", 1000 + VIDA_S), Validacion::Vencida);
        assert_eq!(c.validar(&t, "mcp", "evento", "e1", 1000 + VIDA_S + GUARDAR_S), Validacion::Requerida);
        let t2 = c.emitir("mcp", "evento", "e1", "v", 2000);
        c.gastar(&t2, json!({"resultado": "confirmado"}));
        assert_eq!(c.validar(&t2, "mcp", "evento", "e1", 2000 + VIDA_S + 10), Validacion::Usado(json!({"resultado": "confirmado"})));
    }

    #[test]
    fn sobrevive_a_un_reinicio() {
        let d = CarpetaTemporal::nueva("api-conf");
        let ruta = d.ruta().join(ARCHIVO);
        let mut c = Confirmaciones::cargar(ruta.clone());
        let t = c.emitir("mcp", "evento", "e1", "v1", 50);
        let mut c2 = Confirmaciones::cargar(ruta);
        assert_eq!(c2.validar(&t, "mcp", "evento", "e1", 60), Validacion::Valido { version: "v1".into() });
    }
}
