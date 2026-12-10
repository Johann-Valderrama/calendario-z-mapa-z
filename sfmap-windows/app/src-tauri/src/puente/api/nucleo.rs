use super::comun::{aleatorio_hex, ahora_s, canonico, semilla, sha256_hex};
use super::credencial::{Cliente, Credencial};
use super::herramientas;
use super::http::{Peticion, CUERPO_MAX, RESPUESTA_MAX};
use super::idempotencia::{Decision, Final, Idempotencia};
use super::mcp::{clave_en_ventana, no_autorizado, sin_registro_de_claves, CLAVES};
use serde_json::{json, Value};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const ESPERA_FRONTEND: Duration = Duration::from_secs(62);
const ESPERA_VALIDAR: Duration = Duration::from_secs(10);
pub const REGISTRO: &str = "api-registro.jsonl";
const CREAR: &str = "sfmap_crear";
const CAMBIAR: &str = "sfmap_cambiar";
const BORRAR: &str = "sfmap_borrar";

pub trait Frontend: Send + Sync {
    fn pedir(&self, carga: Value, espera: Duration) -> Option<Value>;
}

pub struct Nucleo {
    pub dir: PathBuf,
    pub cred: Mutex<Credencial>,
    idem: Mutex<Idempotencia>,
    frontend: Box<dyn Frontend>,
    registro: bool,
}

pub fn estado_http(codigo: &str) -> u16 {
    match codigo {
        "NO_AUTORIZADO" => 401,
        "ALCANCE_INSUFICIENTE" | "SOLO_LECTURA" => 403,
        "MAPA_NO_EXISTE" | "CARPETA_NO_EXISTE" | "ELEMENTO_NO_EXISTE" => 404,
        "CLAVE_REUSADA" | "EN_CURSO" | "CAMBIO_DESDE_LA_VISTA" | "ESCRITURA_CRUZADA" | "SIN_MAPA_ABIERTO" | "AMBIGUO" => 409,
        "MAPA_OCUPADO" => 423,
        "RECHAZO_REMOTO" => 422,
        "LIMITE_DE_PETICIONES" => 429,
        "APP_CERRADA" | "NUBE_INCOMPLETA" => 503,
        "ERROR_INTERNO" => 500,
        _ => 400,
    }
}

pub fn error(codigo: &str, mensaje: &str, que_hacer: &str, detalles: Option<Value>) -> Value {
    let mut e = json!({ "codigo": codigo, "mensaje": mensaje, "que_hacer": que_hacer });
    if let Some(d) = detalles {
        e["detalles"] = d;
    }
    json!({ "error": e })
}

pub fn error_interno(herramienta: &str, mensaje: &str) -> Value {
    let q = if herramientas::con_clave(herramienta) {
        "No se escribió nada. No cambies los argumentos ni reintentes en bucle: repite una vez con `clave` = `detalles.clave` y, si vuelve, dile a la persona que Mapa Z falló y dale el `id_correlacion`."
    } else {
        "No cambies los argumentos ni reintentes en bucle: repite una vez y, si vuelve, dile a la persona que Mapa Z falló y dale el `id_correlacion`."
    };
    error("ERROR_INTERNO", mensaje, q, None)
}

pub fn alcance_insuficiente(herramienta: &str, alcance: &str) -> Value {
    let q = match herramienta {
        CREAR => "No se escribió nada y no debes repetir, ni con esta clave ni con otra. Dile a la persona que esta conexión solo tiene permiso de lectura en Mapa Z y no puede crear elementos.",
        CAMBIAR => "No se escribió nada y no debes repetir, ni con esta clave ni con otra. Dile a la persona que esta conexión solo tiene permiso de lectura en Mapa Z y no puede cambiar elementos.",
        BORRAR => "No se borró nada y no debes repetir, ni con esta clave ni con otra. Dile a la persona que esta conexión solo tiene permiso de lectura en Mapa Z y no puede borrar elementos.",
        "sfmap_abrir" => "No reintentes. Dile a la persona que esta conexión solo tiene permiso de lectura en Mapa Z y no puede abrir mapas.",
        _ => "No reintentes. Dile a la persona que esta conexión no tiene permiso para leer Mapa Z.",
    };
    error("ALCANCE_INSUFICIENTE", &format!("El token no tiene el alcance '{alcance}'."), q, None)
}

pub fn incierto(herramienta: &str, clave: &str, pagina: &Value, previstos: Vec<String>) -> Value {
    let q = if herramienta == BORRAR {
        "No cambies nada: repite con los mismos argumentos y `clave` = la `clave` de esta respuesta; borrar otra vez lo ya borrado no hace nada y devuelve `sin_cambios: true`. Para ver qué quedó sin repetir, llama a `reconsultar_con`."
    } else if herramienta == CAMBIAR {
        "No cambies nada: repite con los mismos argumentos y `clave` = la `clave` de esta respuesta; aplicar el mismo cambio otra vez deja el mismo estado y, si ya quedó escrito, devuelve `sin_cambios: true`. Para ver qué quedó sin repetir, llama a `reconsultar_con`."
    } else {
        "No cambies nada: repite con los mismos argumentos y `clave` = la `clave` de esta respuesta; si ya quedó escrito, devuelve `repetida: true` sin duplicar. Para ver qué quedó sin repetir, llama a `reconsultar_con`."
    };
    json!({
        "resultado": "incierto",
        "mensaje": "Mapa Z no respondió a tiempo: pudo haber escrito.",
        "que_hacer": q,
        "clave": clave,
        "reconsultar_con": { "herramienta": "sfmap_leer", "argumentos": { "pagina": pagina, "ids": previstos } },
    })
}

pub fn cuerpo_demasiado_grande(herramienta: &str, clave: Option<&str>) -> Value {
    let q = if herramienta == CREAR {
        "No se escribió nada. Manda menos elementos por llamada (parte la lista en varias) y repite con `clave` = `detalles.clave`."
    } else if herramienta == CAMBIAR {
        "No se escribió nada. Manda menos cambios por llamada (parte la lista en varias) y repite con `clave` = `detalles.clave`."
    } else if herramienta == BORRAR {
        "No se borró nada. Manda menos ids por llamada (parte la lista en varias) y repite con `clave` = `detalles.clave`."
    } else {
        "Manda menos datos en la llamada. Corrígelo y repite."
    };
    let e = error("PARAMETRO_INVALIDO", "El cuerpo de la llamada supera 1 MiB.", q, Some(json!({ "campo": "cuerpo", "esperado": format!("hasta {} bytes", CUERPO_MAX) })));
    if herramientas::con_clave(herramienta) {
        return con_clave_en_error(e, clave);
    }
    e
}

pub fn respuesta_demasiado_grande(herramienta: &str, bytes: usize, v: &Value, clave: Option<&str>) -> Value {
    let lista = ["elementos", "mapas"].iter().find_map(|k| v.get(*k).and_then(Value::as_array)).map_or(0, Vec::len);
    let sugerido = (lista as u128 * RESPUESTA_MAX as u128 * 9 / 10 / bytes.max(1) as u128) as usize;
    let q = match herramienta {
        "sfmap_leer" => "No repitas igual: la respuesta pasaría de 1 MiB. Pide menos de una vez: `limite` = `detalles.limite_sugerido` si viene (y sigue con `siguiente_cursor`), `detalle: \"corto\"`, o filtra con `ids`, `tipos` o `texto`; y repite.",
        "sfmap_seleccion" => "No repitas igual: la respuesta pasaría de 1 MiB. Pide menos de una vez: `limite` = `detalles.limite_sugerido` si viene (y sigue con `siguiente_cursor`), o `detalle: \"corto\"`; y repite.",
        "sfmap_mapas" => "No repitas igual: la respuesta pasaría de 1 MiB. Pide menos de una vez: `limite` = `detalles.limite_sugerido` si viene (y sigue con `siguiente_cursor`), o filtra con `texto` o `carpeta`; y repite.",
        "sfmap_ver" => "No repitas igual: la foto pasaría de 1 MiB. Pide un `lado_max` menor, o solo una `seccion` o un `marco`; y repite.",
        CREAR | CAMBIAR | BORRAR => "La llamada pudo haber escrito, pero su respuesta pasaría de 1 MiB. No repitas: mira qué quedó con sfmap_leer (`detalle: \"corto\"`) y, si falta algo, dile a la persona que Mapa Z falló y dale el `id_correlacion`.",
        _ => "No repitas igual: la respuesta pasaría de 1 MiB. Dile a la persona que Mapa Z falló y dale el `id_correlacion`.",
    };
    let mut d = json!({ "campo": "respuesta", "bytes": bytes, "tope": RESPUESTA_MAX });
    if lista > 1 && sugerido >= 1 {
        d["limite_sugerido"] = json!(sugerido.min(lista - 1));
    }
    let e = error("RESPUESTA_DEMASIADO_GRANDE", &format!("La respuesta ocuparía {bytes} bytes y el tope es {RESPUESTA_MAX}."), q, Some(d));
    if herramientas::con_clave(herramienta) {
        return con_clave_en_error(e, clave);
    }
    e
}

pub fn cuerpo_no_objeto(herramienta: &str) -> Value {
    let q = if herramientas::con_clave(herramienta) {
        "Manda un objeto JSON con los parámetros de la herramienta (GET /v1 o tools/list tienen el esquema). Corrige ese campo y repite con `clave` = `detalles.clave`."
    } else {
        "Manda un objeto JSON con los parámetros de la herramienta (GET /v1 o tools/list tienen el esquema). Corrígelo y repite."
    };
    error("PARAMETRO_INVALIDO", "Los argumentos no son un objeto JSON.", q, Some(json!({ "campo": "argumentos", "esperado": "objeto JSON" })))
}

pub const ESPERADO_CLAVE: &str = "texto de 1 a 200 caracteres, sin caracteres de control ni espacios al principio o al final";

pub fn clave_valida(c: &str) -> bool {
    !c.is_empty() && c.chars().count() <= 200 && c.trim() == c && !c.chars().any(char::is_control)
}

pub fn clave_invalida() -> Value {
    error("PARAMETRO_INVALIDO", "La clave debe tener de 1 a 200 caracteres, sin caracteres de control ni espacios al principio o al final.", "Repite sin `clave`, o con un texto válido.", Some(json!({ "campo": "clave", "esperado": ESPERADO_CLAVE })))
}

pub fn sin_ensayar(args: &Value) -> Value {
    let mut m = args.as_object().cloned().unwrap_or_default();
    m.remove("ensayar");
    Value::Object(m)
}

pub fn entrada_no_leida(herramienta: &str, ruta: &str) -> Value {
    let crear = herramientas::con_clave(herramienta);
    let (mensaje, q, detalles) = if ruta.contains('?') {
        (
            "La ruta trae una consulta (`?…`) y Mapa Z no la lee.",
            if crear { "No se escribió nada. Pon los argumentos en el cuerpo JSON, llama a la ruta sin `?…` y repite con `clave` = `detalles.clave`." } else { "Pon los argumentos en el cuerpo JSON, llama a la ruta sin `?…` y repite." },
            json!({ "campo": "ruta", "recibido": ruta, "esperado": "POST /v1/<herramienta>, sin consulta" }),
        )
    } else {
        (
            "El cuerpo llega con Transfer-Encoding y Mapa Z solo lee cuerpos con Content-Length.",
            if crear { "No se escribió nada. Manda el cuerpo con `Content-Length` y sin `Transfer-Encoding`, y repite con `clave` = `detalles.clave`." } else { "Manda el cuerpo con `Content-Length` y sin `Transfer-Encoding`, y repite." },
            json!({ "campo": "cuerpo", "esperado": "cuerpo JSON con Content-Length" }),
        )
    };
    error("PARAMETRO_INVALIDO", mensaje, q, Some(detalles))
}

pub fn clave_de_respuesta(v: &Value) -> Option<&str> {
    v.get("clave").or_else(|| v.get("error").and_then(|e| e.get("detalles")).and_then(|d| d.get("clave"))).and_then(Value::as_str)
}

pub fn con_correlacion(mut v: Value, id: &str) -> Value {
    if let Some(m) = v.as_object_mut() {
        m.insert("id_correlacion".into(), Value::String(id.into()));
    }
    v
}

fn codigo_de(v: &Value) -> Option<&str> {
    v.get("error").and_then(|e| e.get("codigo")).and_then(Value::as_str)
}

fn token_bearer(p: &Peticion) -> &str {
    p.cabecera("authorization").and_then(|a| a.strip_prefix("Bearer ")).unwrap_or("").trim()
}

fn con_clave_en_error(mut v: Value, clave: Option<&str>) -> Value {
    if let (Some(c), Some(e)) = (clave, v.get_mut("error").and_then(Value::as_object_mut)) {
        let d = e.entry("detalles").or_insert_with(|| json!({}));
        if let Some(d) = d.as_object_mut() {
            d.insert("clave".into(), Value::String(c.into()));
        }
    }
    v
}

impl Nucleo {
    pub fn nuevo(dir: PathBuf, cred: Credencial, idem: Idempotencia, frontend: Box<dyn Frontend>, registro: bool) -> Self {
        Nucleo { dir, cred: Mutex::new(cred), idem: Mutex::new(idem), frontend, registro }
    }

    fn registrar(&self, linea: Value) {
        if !self.registro {
            return;
        }
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(self.dir.join(REGISTRO)) {
            let _ = writeln!(f, "{linea}");
        }
    }

    pub fn atender(&self, p: &Peticion) -> (u16, Value) {
        self.responder(|| self.atender_sin_registro(p))
    }

    pub fn mal_formada(&self, motivo: &str) -> (u16, Value) {
        self.responder(|| {
            let e = error("PARAMETRO_INVALIDO", &format!("Petición HTTP no válida: {motivo}."), "Manda HTTP/1.1 con Content-Length y un cuerpo JSON de menos de 1 MB. Corrígelo y repite.", None);
            (400, e, None, None)
        })
    }

    pub fn demasiado_grande(&self, p: &Peticion) -> (u16, Value) {
        self.responder(|| {
            let nombre = p.ruta.split('?').next().unwrap_or("").strip_prefix("/v1/").unwrap_or("");
            let herramienta = if p.metodo == "POST" { herramientas::buscar(nombre).map(|_| nombre) } else { None };
            let clave = p.cabecera("idempotency-key").map(String::from).or_else(|| herramienta.filter(|h| herramientas::con_clave(h)).map(|_| format!("auto-{}", aleatorio_hex(16))));
            let e = cuerpo_demasiado_grande(herramienta.unwrap_or(""), clave.as_deref());
            (413, e, None, herramienta.map(String::from))
        })
    }

    fn responder(&self, f: impl FnOnce() -> (u16, Value, Option<String>, Option<String>)) -> (u16, Value) {
        let id_correlacion = aleatorio_hex(6);
        let inicio = Instant::now();
        let (mut codigo, cuerpo, cliente, herramienta) = f();
        let mut cuerpo = con_correlacion(cuerpo, &id_correlacion);
        let bytes = cuerpo.to_string().len();
        if bytes > RESPUESTA_MAX {
            let h = herramienta.as_deref().unwrap_or("");
            let grande = respuesta_demasiado_grande(h, bytes, &cuerpo, clave_de_respuesta(&cuerpo));
            cuerpo = con_correlacion(grande, &id_correlacion);
            codigo = estado_http("RESPUESTA_DEMASIADO_GRANDE");
        }
        self.registrar(json!({
            "t": ahora_s(), "id_correlacion": id_correlacion, "cliente": cliente, "herramienta": herramienta, "http": codigo,
            "codigo": codigo_de(&cuerpo), "resultado": cuerpo.get("resultado"), "ms": inicio.elapsed().as_millis() as u64,
        }));
        (codigo, cuerpo)
    }

    fn atender_sin_registro(&self, p: &Peticion) -> (u16, Value, Option<String>, Option<String>) {
        let ruta = p.ruta.split('?').next().unwrap_or("");
        if p.metodo == "GET" && (ruta == "/v1" || ruta == "/v1/") {
            let puerto = self.cred.lock().map(|c| c.puerto).unwrap_or(0);
            return (200, herramientas::openapi(puerto), None, None);
        }
        let nombre = ruta.strip_prefix("/v1/").unwrap_or("");
        let Some(h) = herramientas::buscar(nombre).filter(|_| p.metodo == "POST") else {
            let e = error("PARAMETRO_INVALIDO", "La ruta o el método no existen.", "GET /v1 devuelve el OpenAPI con las rutas válidas (todas son POST /v1/<herramienta>). Corrígelo y repite.", Some(json!({ "campo": "ruta", "recibido": format!("{} {}", p.metodo, ruta), "esperado": "POST /v1/<herramienta>" })));
            return (404, e, None, None);
        };
        if p.ruta.contains('?') || p.cabecera("transfer-encoding").is_some() {
            let clave = herramientas::lleva_clave(h).then(|| self.clave_sin_autenticar(p)).flatten();
            return (400, con_clave_en_error(entrada_no_leida(nombre, &p.ruta), clave.as_deref()), None, Some(nombre.into()));
        }
        let cliente = {
            let mut cred = self.cred.lock().expect("credencial");
            let ahora = ahora_s();
            let c = cred.validar(token_bearer(p), ahora).cloned();
            if c.is_none() && cred.vencida(ahora) {
                cred.renovar(ahora);
                let _ = cred.escribir(&self.dir);
            }
            c
        };
        let Some(cliente) = cliente else {
            let clave = herramientas::lleva_clave(h).then(|| self.clave_sin_autenticar(p)).flatten();
            return (401, con_clave_en_error(no_autorizado(nombre), clave.as_deref()), None, Some(nombre.into()));
        };
        let (codigo, cuerpo) = self.ejecutar(h, nombre, &cliente, p);
        (codigo, cuerpo, Some(cliente.nombre.clone()), Some(nombre.into()))
    }

    fn clave_sin_autenticar(&self, p: &Peticion) -> Option<String> {
        let del_cuerpo = serde_json::from_slice::<Value>(&p.cuerpo).ok().and_then(|v| v.get("clave").and_then(Value::as_str).map(String::from));
        Some(p.cabecera("idempotency-key").map(String::from).or(del_cuerpo).filter(|c| clave_valida(c)).unwrap_or_else(|| format!("auto-{}", aleatorio_hex(16))))
    }

    fn clave_generada(&self, nombre: &str, args: &Value) -> std::io::Result<String> {
        clave_en_ventana(&self.dir.join(CLAVES), &sha256_hex(&format!("{nombre}\n{}", canonico(args))), ahora_s())
    }

    fn ejecutar(&self, h: &Value, nombre: &str, cliente: &Cliente, p: &Peticion) -> (u16, Value) {
        let lleva_clave = herramientas::lleva_clave(h);
        let mut args = match serde_json::from_slice::<Value>(if p.cuerpo.is_empty() { b"{}" } else { &p.cuerpo }) {
            Ok(Value::Object(m)) => m,
            _ => {
                let clave = lleva_clave.then(|| p.cabecera("idempotency-key").map(String::from).unwrap_or_else(|| format!("auto-{}", aleatorio_hex(16))));
                return (400, con_clave_en_error(cuerpo_no_objeto(nombre), clave.as_deref()));
            }
        };
        let clave_cuerpo = if lleva_clave {
            match args.remove("clave") {
                None => None,
                Some(Value::String(c)) => Some(c),
                Some(otro) => {
                    let e = error("PARAMETRO_INVALIDO", "La clave no es un texto.", "Repite sin `clave`, o con un texto válido.", Some(json!({ "campo": "clave", "recibido": otro, "esperado": ESPERADO_CLAVE })));
                    return (400, e);
                }
            }
        } else {
            None
        };
        let clave = if lleva_clave { p.cabecera("idempotency-key").map(String::from).or(clave_cuerpo) } else { None };
        if clave.as_deref().is_some_and(|c| !clave_valida(c)) {
            return (400, clave_invalida());
        }
        let args = Value::Object(args);
        let ensayo = args.get("ensayar").and_then(Value::as_bool) == Some(true);
        let normalizados = sin_ensayar(&args);
        let clave = match (lleva_clave, clave) {
            (true, None) => match self.clave_generada(nombre, &normalizados) {
                Ok(c) => Some(c),
                Err(_) => return (500, sin_registro_de_claves(nombre)),
            },
            (_, c) => c,
        };
        let clave_libre = clave.clone();
        let fallo = |codigo: u16, v: Value| (codigo, con_clave_en_error(v, clave_libre.as_deref()));
        let args = if nombre == CREAR {
            match super::imagen::resolver(&args) {
                Ok(a) => a,
                Err(e) => return fallo(400, e),
            }
        } else {
            args
        };

        let ctx = json!({ "cliente": cliente.nombre, "fase": "validar" });
        match self.frontend.pedir(json!({ "herramienta": nombre, "args": args, "ctx": ctx }), ESPERA_VALIDAR) {
            Some(v) if v.get("error").is_some() => {
                let c = codigo_de(&v).unwrap_or("ERROR_INTERNO").to_string();
                return fallo(estado_http(&c), json!({ "error": v["error"] }));
            }
            Some(v) if v.get("ok").is_some() => {}
            Some(_) => return fallo(500, error_interno(nombre, "Mapa Z devolvió una respuesta que no se entiende.")),
            None => return fallo(500, error_interno(nombre, "Mapa Z no respondió a tiempo.")),
        }
        let alcance = herramientas::alcance(h);
        if !cliente.puede(alcance) {
            return fallo(403, alcance_insuficiente(nombre, alcance));
        }
        let gasta = lleva_clave && !ensayo;
        if gasta {
            let c = clave.as_deref().unwrap_or_default();
            let huella = sha256_hex(&format!("{nombre}\n{}", canonico(&normalizados)));
            let decision = self.idem.lock().expect("idempotencia").reservar(&cliente.nombre, c, &huella, ahora_s());
            match decision {
                Decision::Reusada => return fallo(409, error("CLAVE_REUSADA", "Esa clave ya quedó registrada con otros argumentos.",
                    "No repitas con esta clave. Si es una operación distinta, repite con una clave nueva (o sin `clave`, y el servidor genera otra); si querías repetir la anterior, usa sus mismos argumentos.", None)),
                Decision::EnCurso => return fallo(409, error("EN_CURSO", "Otra llamada con la misma clave sigue en curso.",
                    "Espera unos segundos y repite con los mismos argumentos y `clave` = `detalles.clave`; con otros argumentos esa clave da `CLAVE_REUSADA`.", None)),
                Decision::Guardado(v) => return self.repetida(v, c),
                Decision::Ejecutar => {}
            }
        }
        let terminar = |f: Final| {
            if let (true, Some(c)) = (gasta, &clave) {
                self.idem.lock().expect("idempotencia").terminar(&cliente.nombre, c, f);
            }
        };
        let mut ctx = json!({ "cliente": cliente.nombre, "fase": "ejecutar" });
        if let Some(c) = &clave {
            ctx["clave"] = Value::String(c.clone());
            ctx["semilla"] = Value::String(semilla(&cliente.nombre, c));
        }
        let Some(respuesta) = self.frontend.pedir(json!({ "herramienta": nombre, "args": args, "ctx": ctx }), ESPERA_FRONTEND) else {
            if gasta {
                terminar(Final::Incierto);
                let c = clave.clone().unwrap_or_default();
                let previstos = herramientas::previstos(nombre, &semilla(&cliente.nombre, &c), &args);
                return (200, incierto(nombre, &c, &args["pagina"], previstos));
            }
            return fallo(500, error_interno(nombre, "Mapa Z no respondió a tiempo."));
        };
        if let Some(e) = respuesta.get("error").filter(|e| e.get("codigo").and_then(Value::as_str).is_some()) {
            let codigo = e["codigo"].as_str().unwrap_or("ERROR_INTERNO").to_string();
            let cuerpo = con_clave_en_error(json!({ "error": e }), clave_libre.as_deref());
            terminar(if codigo == "RECHAZO_REMOTO" { Final::Hecho(cuerpo.clone()) } else { Final::Liberar });
            return (estado_http(&codigo), cuerpo);
        }
        let Some(mut ok) = respuesta.get("ok").filter(|v| v.is_object()).cloned() else {
            terminar(Final::Liberar);
            return fallo(500, error_interno(nombre, "Mapa Z devolvió una respuesta que no se entiende."));
        };
        if lleva_clave {
            if let Some(m) = ok.as_object_mut() {
                if gasta {
                    m.entry("repetida").or_insert(Value::Bool(false));
                }
                m.insert("clave".into(), Value::String(clave.clone().unwrap_or_default()));
            }
        }
        match ok.get("resultado").and_then(Value::as_str) {
            Some("confirmado") => terminar(Final::Hecho(ok.clone())),
            Some("incierto") => terminar(Final::Incierto),
            _ => terminar(Final::Liberar),
        }
        (200, ok)
    }

    fn repetida(&self, mut v: Value, clave: &str) -> (u16, Value) {
        let codigo = codigo_de(&v).map(estado_http).unwrap_or(200);
        if let Some(m) = v.as_object_mut() {
            if !m.contains_key("error") {
                m.insert("repetida".into(), Value::Bool(true));
                m.insert("clave".into(), Value::String(clave.into()));
            }
            m.remove("id_correlacion");
        }
        (codigo, v)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Arc;

    pub struct Falso {
        pub respuestas: Mutex<Vec<Option<Value>>>,
        pub cargas: Arc<Mutex<Vec<Value>>>,
    }

    impl Frontend for Falso {
        fn pedir(&self, carga: Value, _espera: Duration) -> Option<Value> {
            let validar = carga["ctx"]["fase"] == "validar";
            self.cargas.lock().unwrap().push(carga);
            if validar {
                return Some(json!({ "ok": {} }));
            }
            let mut r = self.respuestas.lock().unwrap();
            if r.is_empty() { Some(json!({ "ok": { "resultado": "confirmado" } })) } else { r.remove(0) }
        }
    }

    struct ConCarpeta(Falso, #[allow(dead_code)] crate::puente::api::comun::prueba::CarpetaTemporal);

    impl Frontend for ConCarpeta {
        fn pedir(&self, carga: Value, espera: Duration) -> Option<Value> {
            self.0.pedir(carga, espera)
        }
    }

    fn nucleo(respuestas: Vec<Option<Value>>) -> (Nucleo, String, Arc<Mutex<Vec<Value>>>) {
        let cred = Credencial::nueva(1, ahora_s());
        let token = cred.clientes[0].token.clone();
        let cargas = Arc::new(Mutex::new(vec![]));
        let f = Falso { respuestas: Mutex::new(respuestas), cargas: cargas.clone() };
        let dir = crate::puente::api::comun::prueba::CarpetaTemporal::nueva("nucleo");
        let ruta = dir.ruta().to_path_buf();
        (Nucleo::nuevo(ruta, cred, Idempotencia::en_memoria(), Box::new(ConCarpeta(f, dir)), false), token, cargas)
    }

    fn pet(token: &str, ruta: &str, clave: Option<&str>, cuerpo: Value) -> Peticion {
        let mut cabeceras = HashMap::new();
        cabeceras.insert("authorization".into(), format!("Bearer {token}"));
        if let Some(c) = clave {
            cabeceras.insert("idempotency-key".into(), c.into());
        }
        Peticion { metodo: "POST".into(), ruta: ruta.into(), cabeceras, cuerpo: cuerpo.to_string().into_bytes() }
    }

    fn crear(n: &Nucleo, t: &str, clave: Option<&str>, cuerpo: Value) -> (u16, Value) {
        n.atender(&pet(t, "/v1/sfmap_crear", clave, cuerpo))
    }

    fn ejecuciones(c: &Arc<Mutex<Vec<Value>>>) -> usize {
        c.lock().unwrap().iter().filter(|x| x["ctx"]["fase"] == "ejecutar").count()
    }

    #[test]
    fn openapi_sin_token_y_lo_demas_pide_token() {
        let (n, _, _) = nucleo(vec![]);
        let (c, v) = n.atender(&Peticion { metodo: "GET".into(), ruta: "/v1".into(), ..Default::default() });
        assert_eq!((c, v["openapi"].as_str()), (200, Some("3.1.0")));
        assert!(v["id_correlacion"].is_string());
        let (c, v) = n.atender(&pet("malo", "/v1/sfmap_estado", None, json!({})));
        assert_eq!((c, v["error"]["codigo"].as_str()), (401, Some("NO_AUTORIZADO")));
        let (c, _) = n.atender(&pet("x", "/v1/nada", None, json!({})));
        assert_eq!(c, 404);
    }

    #[test]
    fn sin_clave_la_api_genera_una_y_repetir_la_misma_llamada_crea_una_vez() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "confirmado", "elementos": [{ "id": "rect-a-0" }] } }))]);
        let a = json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }] });
        let (c, v) = crear(&n, &t, None, a.clone());
        let auto = v["clave"].as_str().unwrap().to_string();
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool(), auto.starts_with("auto-")), (200, Some("confirmado"), Some(false), true));
        let (c, v) = crear(&n, &t, None, a.clone());
        assert_eq!((c, v["repetida"].as_bool(), v["clave"].as_str()), (200, Some(true), Some(auto.as_str())));
        assert_eq!(ejecuciones(&cargas), 1);
        let (_, v) = crear(&n, &t, None, json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 9, "y": 0 } }] }));
        assert_ne!(v["clave"].as_str().unwrap(), auto);
    }

    #[test]
    fn la_misma_clave_crea_una_vez() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "confirmado", "elementos": [{ "id": "rect-a-0" }] } }))]);
        let a = json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }] });
        let (c, v) = crear(&n, &t, Some("k1"), a.clone());
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool(), v["clave"].as_str()), (200, Some("confirmado"), Some(false), Some("k1")));
        let (c, v) = crear(&n, &t, Some("k1"), a.clone());
        assert_eq!((c, v["repetida"].as_bool(), v["elementos"][0]["id"].as_str()), (200, Some(true), Some("rect-a-0")));
        let mut otra = a.clone();
        otra["si_version"] = json!(3);
        let (c, v) = crear(&n, &t, Some("k1"), otra);
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["clave"].as_str()), (409, Some("CLAVE_REUSADA"), Some("k1")));
        assert_eq!(ejecuciones(&cargas), 1);
        let ctx = cargas.lock().unwrap().iter().find(|x| x["ctx"]["fase"] == "ejecutar").unwrap()["ctx"].clone();
        assert_eq!(ctx["semilla"], sha256_hex("mcp\nk1"));
    }

    #[test]
    fn un_error_sin_escritura_libera_la_clave_y_la_trae_en_detalles() {
        let (n, t, cargas) = nucleo(vec![
            Some(json!({ "error": { "codigo": "MAPA_OCUPADO", "mensaje": "m", "que_hacer": "q", "detalles": { "motivo": "editando" } } })),
            Some(json!({ "error": { "codigo": "CAMBIO_DESDE_LA_VISTA", "mensaje": "m", "que_hacer": "q" } })),
        ]);
        let a = json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }], "si_version": 1 });
        let (c, v) = crear(&n, &t, Some("K"), a.clone());
        assert_eq!((c, v["error"]["detalles"]["clave"].as_str(), v["error"]["detalles"]["motivo"].as_str()), (423, Some("K"), Some("editando")));
        let (c, _) = crear(&n, &t, Some("K"), a.clone());
        assert_eq!(c, 409);
        let mut b = a.clone();
        b["si_version"] = json!(2);
        let (c, v) = crear(&n, &t, Some("K"), b);
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool()), (200, Some("confirmado"), Some(false)));
        assert_eq!(ejecuciones(&cargas), 3);
    }

    #[test]
    fn una_imagen_por_ruta_llega_al_frontend_incrustada_y_una_ruta_mala_no_ejecuta() {
        let (n, t, cargas) = nucleo(vec![]);
        let dir = crate::puente::api::comun::prueba::CarpetaTemporal::nueva("ruta");
        let svg = dir.ruta().join("i.svg");
        std::fs::write(&svg, "<svg viewBox=\"0 0 8 8\"/>").unwrap();
        let a = json!({ "pagina": "p", "elementos": [{ "tipo": "imagen", "centro": { "x": 0, "y": 0 }, "ruta": svg.to_str().unwrap() }] });
        let (c, _) = crear(&n, &t, Some("K"), a.clone());
        assert_eq!(c, 200);
        let enviados: Vec<Value> = cargas.lock().unwrap().iter().map(|x| x["args"]["elementos"][0].clone()).collect();
        assert!(enviados.iter().all(|e| e["svg"] == "<svg viewBox=\"0 0 8 8\"/>" && e.get("ruta").is_none()));
        let (c, v) = crear(&n, &t, Some("K"), a.clone());
        assert_eq!((c, v["repetida"].as_bool()), (200, Some(true)));
        let malo = json!({ "pagina": "p", "elementos": [{ "tipo": "imagen", "centro": { "x": 0, "y": 0 }, "ruta": "relativa.png" }] });
        let (c, v) = crear(&n, &t, Some("K2"), malo);
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str(), v["error"]["detalles"]["clave"].as_str()),
            (400, Some("PARAMETRO_INVALIDO"), Some("elementos[0].ruta"), Some("K2")));
        assert_eq!(ejecuciones(&cargas), 1);
    }

    #[test]
    fn borrar_lleva_clave_pide_escribir_y_sin_respuesta_es_incierto_con_los_ids() {
        let (n, t, cargas) = nucleo(vec![None]);
        let a = json!({ "pagina": "p", "ids": ["rect-1", "conn-2"] });
        let (c, v) = n.atender(&pet(&t, "/v1/sfmap_borrar", Some("B"), a.clone()));
        assert_eq!((c, v["resultado"].as_str(), v["clave"].as_str()), (200, Some("incierto"), Some("B")));
        assert_eq!(v["reconsultar_con"]["argumentos"]["ids"], json!(["rect-1", "conn-2"]));
        assert!(v["que_hacer"].as_str().unwrap().contains("sin_cambios"));
        let (c, v) = n.atender(&pet(&t, "/v1/sfmap_borrar", Some("B"), a));
        assert_eq!((c, v["repetida"].as_bool()), (200, Some(false)));
        assert_eq!(ejecuciones(&cargas), 2);
        let mut cred = n.cred.lock().unwrap();
        let lectura = cred.clientes.iter_mut().find(|c| !c.puede("escribir")).map(|c| c.token.clone());
        drop(cred);
        if let Some(tl) = lectura {
            let (c, v) = n.atender(&pet(&tl, "/v1/sfmap_borrar", Some("B2"), json!({ "pagina": "p", "ids": ["x"] })));
            assert_eq!((c, v["error"]["codigo"].as_str()), (403, Some("ALCANCE_INSUFICIENTE")));
            assert!(v["error"]["que_hacer"].as_str().unwrap().contains("no puede borrar"));
        }
    }

    #[test]
    fn sin_respuesta_es_incierto_con_reconsulta_y_el_reintento_vuelve_a_ejecutar() {
        let (n, t, cargas) = nucleo(vec![None, Some(json!({ "ok": { "resultado": "confirmado", "repetida": true } }))]);
        let a = json!({ "pagina": "p", "elementos": [{ "tipo": "figura", "forma": "rect", "centro": { "x": 0, "y": 0 } }] });
        let (_, v) = crear(&n, &t, Some("K"), a.clone());
        assert_eq!((v["resultado"].as_str(), v["clave"].as_str()), (Some("incierto"), Some("K")));
        assert_eq!(v["reconsultar_con"]["argumentos"]["ids"][0].as_str().unwrap().split('-').count(), 3);
        let (_, v) = crear(&n, &t, Some("K"), a);
        assert_eq!((v["resultado"].as_str(), v["repetida"].as_bool()), (Some("confirmado"), Some(true)));
        assert_eq!(ejecuciones(&cargas), 2);
    }

    fn cambiar(n: &Nucleo, t: &str, clave: Option<&str>, cuerpo: Value) -> (u16, Value) {
        n.atender(&pet(t, "/v1/sfmap_cambiar", clave, cuerpo))
    }

    fn mover() -> Value {
        json!({ "pagina": "p", "cambios": [{ "id": "rect-a-0", "x": 5 }, { "id": "sticky-b-1", "texto": "t" }] })
    }

    #[test]
    fn cambiar_con_la_misma_clave_ejecuta_una_vez_y_otros_argumentos_dan_clave_reusada() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "confirmado", "sin_cambios": false } }))]);
        let (c, v) = cambiar(&n, &t, Some("k1"), mover());
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool(), v["clave"].as_str()), (200, Some("confirmado"), Some(false), Some("k1")));
        let (c, v) = cambiar(&n, &t, Some("k1"), mover());
        assert_eq!((c, v["repetida"].as_bool(), v["sin_cambios"].as_bool()), (200, Some(true), Some(false)));
        let mut otra = mover();
        otra["cambios"][0]["x"] = json!(6);
        let (c, v) = cambiar(&n, &t, Some("k1"), otra);
        assert_eq!((c, v["error"]["codigo"].as_str()), (409, Some("CLAVE_REUSADA")));
        assert_eq!(ejecuciones(&cargas), 1);
    }

    #[test]
    fn cambiar_sin_clave_la_genera_y_un_ensayo_no_la_gasta() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "ensayo" } })), Some(json!({ "ok": { "resultado": "confirmado" } }))]);
        let mut a = mover();
        a["ensayar"] = json!(true);
        let (_, ensayo) = cambiar(&n, &t, None, a);
        let (_, real) = cambiar(&n, &t, None, mover());
        assert_eq!((ensayo["resultado"].as_str(), real["resultado"].as_str(), real["repetida"].as_bool()), (Some("ensayo"), Some("confirmado"), Some(false)));
        assert_eq!(ensayo["clave"], real["clave"]);
        assert_eq!(ejecuciones(&cargas), 2);
    }

    #[test]
    fn cambiar_sin_respuesta_es_incierto_con_los_ids_pedidos_y_su_texto() {
        let (n, t, _) = nucleo(vec![None]);
        let (_, v) = cambiar(&n, &t, Some("K"), mover());
        assert_eq!((v["resultado"].as_str(), v["clave"].as_str()), (Some("incierto"), Some("K")));
        assert_eq!(v["reconsultar_con"]["argumentos"]["ids"], json!(["rect-a-0", "sticky-b-1"]));
        assert!(v["que_hacer"].as_str().unwrap().contains("sin_cambios: true"));
    }

    #[test]
    fn cambiar_con_un_token_de_lectura_dice_que_no_puede_cambiar() {
        let q = alcance_insuficiente("sfmap_cambiar", "escribir")["error"]["que_hacer"].as_str().unwrap().to_string();
        assert!(q.contains("no puede cambiar elementos"), "{q}");
    }

    #[test]
    fn rechazo_remoto_queda_registrado_y_un_ensayo_no_gasta_la_clave() {
        let (n, t, cargas) = nucleo(vec![
            Some(json!({ "ok": { "resultado": "ensayo" } })),
            Some(json!({ "error": { "codigo": "RECHAZO_REMOTO", "mensaje": "m", "que_hacer": "q" } })),
        ]);
        let mut a = json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }], "ensayar": true });
        let (c, v) = crear(&n, &t, None, a.clone());
        assert_eq!((c, v["resultado"].as_str()), (200, Some("ensayo")));
        assert!(v["clave"].as_str().unwrap().starts_with("auto-"));
        a["ensayar"] = json!(false);
        let (c, _) = crear(&n, &t, Some("R"), a.clone());
        assert_eq!(c, 422);
        let (c, v) = crear(&n, &t, Some("R"), a);
        assert_eq!((c, v["error"]["codigo"].as_str()), (422, Some("RECHAZO_REMOTO")));
        assert_eq!(ejecuciones(&cargas), 2);
    }

    fn nota() -> Value {
        json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }] })
    }

    fn semillas(c: &Arc<Mutex<Vec<Value>>>) -> Vec<String> {
        c.lock().unwrap().iter().filter(|x| x["ctx"]["fase"] == "ejecutar").map(|x| x["ctx"]["semilla"].as_str().unwrap_or("").to_string()).collect()
    }

    #[test]
    fn un_ensayo_sin_clave_usa_la_clave_que_tendra_la_llamada_real_y_asi_los_mismos_ids() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "ensayo" } })), Some(json!({ "ok": { "resultado": "confirmado" } })), Some(json!({ "ok": { "resultado": "ensayo" } }))]);
        let mut a = nota();
        a["ensayar"] = json!(true);
        let (_, ensayo) = crear(&n, &t, None, a.clone());
        let (_, real) = crear(&n, &t, None, nota());
        a["ensayar"] = json!(false);
        let (_, repetida) = crear(&n, &t, None, a.clone());
        assert_eq!((ensayo["resultado"].as_str(), real["resultado"].as_str(), real["repetida"].as_bool(), repetida["repetida"].as_bool()), (Some("ensayo"), Some("confirmado"), Some(false), Some(true)));
        assert_eq!((ensayo["clave"].as_str(), repetida["clave"].as_str()), (real["clave"].as_str(), real["clave"].as_str()));
        let s = semillas(&cargas);
        assert_eq!((s.len(), s[0] == s[1]), (2, true));
        let previstos = herramientas::ids_previstos(&s[0], &nota()["elementos"]);
        assert_eq!(previstos, herramientas::ids_previstos(&semilla("mcp", real["clave"].as_str().unwrap()), &nota()["elementos"]));
    }

    #[test]
    fn una_clave_con_salto_de_linea_control_o_espacios_en_los_bordes_es_parametro_invalido_y_no_ejecuta() {
        let (n, t, cargas) = nucleo(vec![]);
        for mala in ["a\r\nContent-Length: 0", "a\nb", "a\tb", " a", "a ", "\u{7f}"] {
            let mut cuerpo = nota();
            cuerpo["clave"] = json!(mala);
            let (c, v) = crear(&n, &t, None, cuerpo);
            assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str()), (400, Some("PARAMETRO_INVALIDO"), Some("clave")), "{mala:?}");
        }
        let mut buena = nota();
        buena["clave"] = json!("a b-ñ");
        assert_eq!(crear(&n, &t, None, buena).0, 200);
        assert_eq!(ejecuciones(&cargas), 1);
    }

    #[test]
    fn una_consulta_en_la_ruta_o_un_cuerpo_troceado_es_parametro_invalido_con_su_campo_y_no_ejecuta() {
        let (n, t, cargas) = nucleo(vec![]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfmap_leer?pagina=X", None, json!({})));
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str()), (400, Some("PARAMETRO_INVALIDO"), Some("ruta")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfmap_crear?x=1", Some("kq"), nota()));
        assert_eq!((c, v["error"]["detalles"]["clave"].as_str()), (400, Some("kq")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().starts_with("No se escribió nada."));
        let mut p = pet(&t, "/v1/sfmap_leer", None, json!({}));
        p.cabeceras.insert("transfer-encoding".into(), "chunked".into());
        let (c, v) = n.atender(&p);
        assert_eq!((c, v["error"]["detalles"]["campo"].as_str()), (400, Some("cuerpo")));
        assert_eq!(cargas.lock().unwrap().len(), 0);
    }

    #[test]
    fn dos_clientes_con_la_misma_clave_crean_dos_veces_con_ids_distintos() {
        let (n, t, cargas) = nucleo(vec![]);
        let otro = {
            let mut cred = n.cred.lock().unwrap();
            let mut c = cred.clientes[0].clone();
            c.nombre = "otro".into();
            c.token = aleatorio_hex(32);
            cred.clientes.push(c.clone());
            c.token
        };
        let (_, a) = crear(&n, &t, Some("K"), nota());
        let (_, b) = crear(&n, &otro, Some("K"), nota());
        assert_eq!((a["repetida"].as_bool(), b["repetida"].as_bool()), (Some(false), Some(false)));
        let s = semillas(&cargas);
        assert_eq!((s.len(), s[0] != s[1]), (2, true));
    }

    #[test]
    fn un_token_malo_no_escribe_el_registro_de_claves_y_trae_una_clave_libre() {
        let (n, _, _) = nucleo(vec![]);
        let (c, v) = crear(&n, "malo", None, nota());
        assert_eq!((c, v["error"]["detalles"]["clave"].as_str().map(|k| k.starts_with("auto-"))), (401, Some(true)));
        assert!(!n.dir.join(CLAVES).exists());
    }

    #[test]
    fn un_token_sin_escribir_es_alcance_insuficiente_y_no_ejecuta() {
        let (n, t, cargas) = nucleo(vec![]);
        n.cred.lock().unwrap().clientes[0].alcances = vec!["leer".into()];
        let (c, v) = crear(&n, &t, Some("K"), nota());
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["clave"].as_str()), (403, Some("ALCANCE_INSUFICIENTE"), Some("K")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().contains("no debes repetir"));
        assert_eq!(ejecuciones(&cargas), 0);
    }

    #[test]
    fn abrir_pide_escribir_y_las_lecturas_piden_leer_y_cada_una_dice_su_texto() {
        let (n, t, cargas) = nucleo(vec![]);
        n.cred.lock().unwrap().clientes[0].alcances = vec!["leer".into()];
        let (c, v) = n.atender(&pet(&t, "/v1/sfmap_abrir", None, json!({ "pagina": "p" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (403, Some("ALCANCE_INSUFICIENTE")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().contains("no puede abrir mapas"));
        assert_eq!(ejecuciones(&cargas), 0);
        n.cred.lock().unwrap().clientes[0].alcances = vec!["escribir".into()];
        for h in ["sfmap_estado", "sfmap_mapas", "sfmap_leer", "sfmap_seleccion"] {
            let (c, v) = n.atender(&pet(&t, &format!("/v1/{h}"), None, json!({})));
            assert_eq!((c, v["error"]["codigo"].as_str()), (403, Some("ALCANCE_INSUFICIENTE")), "{h}");
            assert!(v["error"]["que_hacer"].as_str().unwrap().contains("no tiene permiso para leer"), "{h}");
        }
        assert_eq!(ejecuciones(&cargas), 0);
    }

    #[test]
    fn una_clave_en_curso_es_en_curso_con_su_clave() {
        let (n, t, cargas) = nucleo(vec![]);
        let huella = sha256_hex(&format!("sfmap_crear\n{}", canonico(&nota())));
        assert_eq!(n.idem.lock().unwrap().reservar("mcp", "K", &huella, ahora_s()), Decision::Ejecutar);
        let (c, v) = crear(&n, &t, Some("K"), nota());
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["clave"].as_str()), (409, Some("EN_CURSO"), Some("K")));
        assert_eq!(ejecuciones(&cargas), 0);
    }

    #[test]
    fn no_autorizado_por_http_dice_lo_mismo_que_por_mcp_y_trae_la_clave() {
        let (n, _, _) = nucleo(vec![]);
        let (c, v) = crear(&n, "malo", Some("K1"), nota());
        let e = &v["error"];
        assert_eq!((c, e["codigo"].as_str(), e["detalles"]["clave"].as_str()), (401, Some("NO_AUTORIZADO"), Some("K1")));
        assert_eq!(e["que_hacer"], super::no_autorizado(CREAR)["error"]["que_hacer"]);
        assert!(e["que_hacer"].as_str().unwrap().starts_with("No se escribió nada."));
        let (_, v) = crear(&n, "malo", None, nota());
        assert!(v["error"]["detalles"]["clave"].as_str().unwrap().starts_with("auto-"));
        let (c, v) = n.atender(&pet("malo", "/v1/sfmap_estado", None, json!({})));
        assert_eq!((c, &v["error"]["que_hacer"], v["error"].get("detalles")), (401, &super::no_autorizado("sfmap_estado")["error"]["que_hacer"], None));
    }

    #[test]
    fn limite_de_peticiones_es_429_con_su_espera_y_deja_la_clave_libre() {
        let limite = json!({ "error": { "codigo": "LIMITE_DE_PETICIONES", "mensaje": "m", "que_hacer": "q", "detalles": { "reintentar_en_s": 7 } } });
        let (n, t, cargas) = nucleo(vec![Some(limite)]);
        let (c, v) = crear(&n, &t, Some("L"), nota());
        assert_eq!((c, v["error"]["detalles"]["reintentar_en_s"].as_u64(), v["error"]["detalles"]["clave"].as_str()), (429, Some(7), Some("L")));
        let (c, v) = crear(&n, &t, Some("L"), nota());
        assert_eq!((c, v["resultado"].as_str()), (200, Some("confirmado")));
        assert_eq!(ejecuciones(&cargas), 2);
    }

    #[test]
    fn error_interno_es_500_con_la_clave_libre_y_sin_respuesta_tambien() {
        let interno = json!({ "error": { "codigo": "ERROR_INTERNO", "mensaje": "m", "que_hacer": "q" } });
        let (n, t, cargas) = nucleo(vec![Some(interno), None]);
        let (c, v) = crear(&n, &t, Some("E"), nota());
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["clave"].as_str()), (500, Some("ERROR_INTERNO"), Some("E")));
        let (_, v) = n.atender(&pet(&t, "/v1/sfmap_estado", None, json!({})));
        assert_eq!(v["error"]["codigo"], "ERROR_INTERNO");
        let (_, v) = crear(&n, &t, Some("E"), nota());
        assert_eq!(v["resultado"], "confirmado");
        assert_eq!(ejecuciones(&cargas), 3);
    }

    fn leer_con_relleno(largo: usize, elementos: usize) -> (u16, Value) {
        let els: Vec<Value> = (0..elementos).map(|i| json!({ "id": format!("e{i}") })).collect();
        let (n, t, _) = nucleo(vec![Some(json!({ "ok": { "elementos": els, "relleno": "x".repeat(largo) } }))]);
        n.atender(&pet(&t, "/v1/sfmap_leer", None, json!({ "detalle": "completo" })))
    }

    #[test]
    fn una_respuesta_de_hasta_1_mib_sale_entera_y_un_byte_mas_es_respuesta_demasiado_grande_con_el_limite_sugerido() {
        let (_, v) = leer_con_relleno(10, 4);
        let base = v.to_string().len();
        let (c, v) = leer_con_relleno(10 + RESPUESTA_MAX - base, 4);
        assert_eq!((c, v.to_string().len(), v.get("error").is_none()), (200, RESPUESTA_MAX, true));
        let (c, v) = leer_con_relleno(11 + RESPUESTA_MAX - base, 4);
        let e = &v["error"];
        assert_eq!((c, e["codigo"].as_str(), e["detalles"]["bytes"].as_u64(), e["detalles"]["tope"].as_u64()), (400, Some("RESPUESTA_DEMASIADO_GRANDE"), Some(RESPUESTA_MAX as u64 + 1), Some(RESPUESTA_MAX as u64)));
        assert_eq!(e["detalles"]["limite_sugerido"].as_u64(), Some(3));
        assert!(e["que_hacer"].as_str().unwrap().contains("detalle: \"corto\"") && v["id_correlacion"].is_string());
        let (_, v) = leer_con_relleno(2 * RESPUESTA_MAX, 1);
        assert!(v["error"]["detalles"].get("limite_sugerido").is_none());
    }

    #[test]
    fn un_ensayo_con_clave_no_la_gasta_y_la_llamada_real_con_esa_clave_escribe() {
        let (n, t, cargas) = nucleo(vec![Some(json!({ "ok": { "resultado": "ensayo" } }))]);
        let mut a = nota();
        a["ensayar"] = json!(true);
        let (_, v) = crear(&n, &t, Some("E"), a);
        assert_eq!((v["resultado"].as_str(), v["clave"].as_str()), (Some("ensayo"), Some("E")));
        let (c, v) = crear(&n, &t, Some("E"), nota());
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool()), (200, Some("confirmado"), Some(false)));
        assert_eq!(ejecuciones(&cargas), 2);
    }

    #[test]
    fn un_401_con_el_token_vencido_renueva_api_json_en_el_acto() {
        let (n, viejo, _) = nucleo(vec![]);
        n.cred.lock().unwrap().clientes[0].vence = 1;
        let (c, _) = n.atender(&pet(&viejo, "/v1/sfmap_estado", None, json!({})));
        assert_eq!(c, 401);
        let nuevo = crate::puente::api::credencial::leer_cliente(&n.dir, "mcp").unwrap().token;
        assert_ne!(nuevo, viejo);
        let (c, _) = n.atender(&pet(&nuevo, "/v1/sfmap_estado", None, json!({})));
        assert_eq!(c, 200);
    }

    #[test]
    fn crear_con_argumentos_que_no_son_objeto_trae_la_clave() {
        let (n, t, _) = nucleo(vec![]);
        let mut p = pet(&t, "/v1/sfmap_crear", None, json!([1]));
        let (c, v) = n.atender(&p);
        assert_eq!((c, v["error"]["codigo"].as_str()), (400, Some("PARAMETRO_INVALIDO")));
        assert!(v["error"]["detalles"]["clave"].as_str().unwrap().starts_with("auto-"));
        p.cabeceras.insert("idempotency-key".into(), "K9".into());
        assert_eq!(n.atender(&p).1["error"]["detalles"]["clave"], "K9");
        let (_, v) = n.atender(&pet(&t, "/v1/sfmap_leer", None, json!("x")));
        assert!(v["error"]["detalles"].get("clave").is_none());
    }

    #[test]
    fn abrir_no_usa_clave_y_una_clave_que_no_es_texto_es_parametro_invalido() {
        let (n, t, cargas) = nucleo(vec![]);
        let (c, _) = n.atender(&pet(&t, "/v1/sfmap_abrir", Some("k"), json!({ "pagina": "p" })));
        assert_eq!(c, 200);
        assert!(cargas.lock().unwrap().iter().all(|x| x["ctx"].get("clave").is_none()));
        let (c, v) = crear(&n, &t, None, json!({ "pagina": "p", "elementos": [], "clave": 7 }));
        assert_eq!((c, v["error"]["detalles"]["campo"].as_str()), (400, Some("clave")));
        assert!(v["error"]["detalles"].get("clave").is_none());
    }
}
