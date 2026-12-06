use super::comun::{escribir_json, leer_json};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;

pub const VIDA_S: u64 = 24 * 3600;
pub const ARCHIVO: &str = "api-idempotencia.json";

#[derive(Clone, Debug, PartialEq)]
enum Estado {
    EnCurso,
    Incierto,
    Hecho(Value),
}

#[derive(Clone, Debug)]
struct Entrada {
    huella: String,
    estado: Estado,
    creado: u64,
}

#[derive(Debug, PartialEq)]
pub enum Decision {
    Ejecutar,
    EnCurso,
    Reusada,
    Guardado(Value),
}

#[derive(Debug, PartialEq)]
pub enum Final {
    Hecho(Value),
    Incierto,
    Liberar,
}

pub struct Idempotencia {
    mapa: HashMap<(String, String), Entrada>,
    ruta: Option<PathBuf>,
}

impl Idempotencia {
    pub fn en_memoria() -> Self {
        Idempotencia { mapa: HashMap::new(), ruta: None }
    }

    pub fn cargar(ruta: PathBuf, ahora: u64) -> Self {
        let mut mapa = HashMap::new();
        if let Some(Value::Array(lista)) = leer_json(&ruta).and_then(|v| v.get("entradas").cloned()) {
            for e in lista {
                let (Some(cliente), Some(clave), Some(huella), Some(creado)) = (
                    e.get("cliente").and_then(Value::as_str),
                    e.get("clave").and_then(Value::as_str),
                    e.get("huella").and_then(Value::as_str),
                    e.get("creado").and_then(Value::as_u64),
                ) else {
                    continue;
                };
                if creado + VIDA_S <= ahora {
                    continue;
                }
                let estado = match e.get("resultado") {
                    Some(r) if !r.is_null() => Estado::Hecho(r.clone()),
                    _ => Estado::Incierto,
                };
                mapa.insert((cliente.into(), clave.into()), Entrada { huella: huella.into(), estado, creado });
            }
        }
        Idempotencia { mapa, ruta: Some(ruta) }
    }

    fn podar(&mut self, ahora: u64) {
        self.mapa.retain(|_, e| e.creado + VIDA_S > ahora);
    }

    fn guardar(&self) {
        let Some(ruta) = &self.ruta else { return };
        let entradas: Vec<Value> = self
            .mapa
            .iter()
            .map(|((cliente, clave), e)| {
                let resultado = match &e.estado {
                    Estado::Hecho(v) => v.clone(),
                    _ => Value::Null,
                };
                json!({ "cliente": cliente, "clave": clave, "huella": e.huella, "creado": e.creado, "resultado": resultado })
            })
            .collect();
        let _ = escribir_json(ruta, &json!({ "entradas": entradas }));
    }

    pub fn reservar(&mut self, cliente: &str, clave: &str, huella: &str, ahora: u64) -> Decision {
        self.podar(ahora);
        let k = (cliente.to_string(), clave.to_string());
        if let Some(e) = self.mapa.get_mut(&k) {
            if e.huella != huella {
                return Decision::Reusada;
            }
            match &e.estado {
                Estado::EnCurso => return Decision::EnCurso,
                Estado::Hecho(v) => return Decision::Guardado(v.clone()),
                Estado::Incierto => {
                    e.estado = Estado::EnCurso;
                    return Decision::Ejecutar;
                }
            }
        }
        self.mapa.insert(k, Entrada { huella: huella.into(), estado: Estado::EnCurso, creado: ahora });
        Decision::Ejecutar
    }

    pub fn terminar(&mut self, cliente: &str, clave: &str, f: Final) {
        let k = (cliente.to_string(), clave.to_string());
        match f {
            Final::Liberar => {
                if self.mapa.get(&k).is_some_and(|e| e.estado == Estado::EnCurso) {
                    self.mapa.remove(&k);
                }
            }
            Final::Incierto => {
                if let Some(e) = self.mapa.get_mut(&k) {
                    e.estado = Estado::Incierto;
                }
            }
            Final::Hecho(v) => {
                if let Some(e) = self.mapa.get_mut(&k) {
                    e.estado = Estado::Hecho(v);
                }
            }
        }
        self.guardar();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn misma_clave_mismos_argumentos_devuelve_lo_guardado_y_otros_argumentos_es_reusada() {
        let mut i = Idempotencia::en_memoria();
        assert_eq!(i.reservar("mcp", "k", "h1", 0), Decision::Ejecutar);
        assert_eq!(i.reservar("mcp", "k", "h1", 1), Decision::EnCurso);
        assert_eq!(i.reservar("mcp", "k", "h2", 1), Decision::Reusada);
        i.terminar("mcp", "k", Final::Hecho(json!({"resultado": "confirmado"})));
        assert_eq!(i.reservar("mcp", "k", "h1", 2), Decision::Guardado(json!({"resultado": "confirmado"})));
        assert_eq!(i.reservar("mcp", "k", "h2", 2), Decision::Reusada);
    }

    #[test]
    fn la_clave_vale_por_cliente() {
        let mut i = Idempotencia::en_memoria();
        assert_eq!(i.reservar("mcp", "k", "h", 0), Decision::Ejecutar);
        assert_eq!(i.reservar("otro", "k", "h", 0), Decision::Ejecutar);
    }

    #[test]
    fn incierto_deja_repetir_con_la_misma_huella_y_liberar_no_gasta_la_clave() {
        let mut i = Idempotencia::en_memoria();
        i.reservar("mcp", "k", "h", 0);
        i.terminar("mcp", "k", Final::Incierto);
        assert_eq!(i.reservar("mcp", "k", "h2", 1), Decision::Reusada);
        assert_eq!(i.reservar("mcp", "k", "h", 1), Decision::Ejecutar);
        i.reservar("mcp", "v", "h", 1);
        i.terminar("mcp", "v", Final::Liberar);
        assert_eq!(i.reservar("mcp", "v", "otra", 1), Decision::Ejecutar);
    }

    #[test]
    fn dura_24_h_y_sobrevive_a_un_reinicio() {
        let d = CarpetaTemporal::nueva("api-idem");
        let ruta = d.ruta().join(ARCHIVO);
        let mut i = Idempotencia::cargar(ruta.clone(), 100);
        i.reservar("mcp", "k", "h", 100);
        i.terminar("mcp", "k", Final::Hecho(json!(1)));
        i.reservar("mcp", "u", "h", 100);
        i.terminar("mcp", "u", Final::Incierto);
        let mut j = Idempotencia::cargar(ruta.clone(), 200);
        assert_eq!(j.reservar("mcp", "k", "h", 200), Decision::Guardado(json!(1)));
        assert_eq!(j.reservar("mcp", "u", "h", 200), Decision::Ejecutar);
        let mut k = Idempotencia::cargar(ruta, 100 + VIDA_S);
        assert_eq!(k.reservar("mcp", "k", "otra", 100 + VIDA_S), Decision::Ejecutar);
    }
}
