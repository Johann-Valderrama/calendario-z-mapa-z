use super::comun::{aleatorio_hex, ahora_s, canonico, sha256_hex};
use super::confirmaciones::{Confirmaciones, Validacion};
use super::credencial::{Cliente, Credencial};
use super::herramientas;
use super::http::Peticion;
use super::idempotencia::{Decision, Final, Idempotencia};
use serde_json::{json, Map, Value};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const ESPERA_FRONTEND: Duration = Duration::from_secs(62);
pub const REGISTRO: &str = "api-registro.jsonl";

pub trait Frontend: Send + Sync {
    fn pedir(&self, carga: Value, espera: Duration) -> Option<Value>;
}

pub struct Nucleo {
    pub dir: PathBuf,
    pub cred: Mutex<Credencial>,
    idem: Mutex<Idempotencia>,
    conf: Mutex<Confirmaciones>,
    pub modo_pruebas: bool,
    frontend: Box<dyn Frontend>,
    registro: bool,
}

pub fn estado_http(codigo: &str) -> u16 {
    match codigo {
        "NO_AUTORIZADO" => 401,
        "ALCANCE_INSUFICIENTE" | "MODO_PRUEBAS_BLOQUEA" | "CALENDARIO_SOLO_LECTURA" | "NO_PERMITIDO_EN_SERIE" => 403,
        "NO_ENCONTRADO" | "CALENDARIO_NO_EXISTE" => 404,
        "CLAVE_REUSADA" | "EN_CURSO" | "CAMBIO_DESDE_LA_VISTA" | "ID_PENDIENTE" => 409,
        "RECHAZO_REMOTO" => 422,
        "LIMITE_DE_PETICIONES" => 429,
        "SIN_GOOGLE" | "SIN_TODOIST" | "APP_CERRADA" => 503,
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

pub const ERROR_INTERNO_QUE_HACER: &str =
    "No cambies los argumentos ni reintentes en bucle; repite una vez con la misma clave y, si vuelve, dile a la persona que Calendario Z falló y dale el id_correlacion.";

pub fn error_interno(mensaje: &str) -> Value {
    error("ERROR_INTERNO", mensaje, ERROR_INTERNO_QUE_HACER, None)
}

fn con_correlacion(mut v: Value, id: &str) -> Value {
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

const NO_AUTORIZADO_QUE_HACER: &str =
    "Relee api.json en la carpeta de datos de Calendario Z y repite una vez sin imprimir el token. Si sigue, dile a la persona que Calendario Z no acepta la conexión; que cierre y abra Calendario Z.";

impl Nucleo {
    pub fn nuevo(dir: PathBuf, cred: Credencial, idem: Idempotencia, conf: Confirmaciones, modo_pruebas: bool, frontend: Box<dyn Frontend>, registro: bool) -> Self {
        Nucleo { dir, cred: Mutex::new(cred), idem: Mutex::new(idem), conf: Mutex::new(conf), modo_pruebas, frontend, registro }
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
            let e = error("PARAMETRO_INVALIDO", &format!("Petición HTTP no válida: {motivo}."), "Manda HTTP/1.1 con Content-Length y un cuerpo JSON de menos de 1 MB.", None);
            (400, e, None, None)
        })
    }

    fn responder(&self, f: impl FnOnce() -> (u16, Value, Option<String>, Option<String>)) -> (u16, Value) {
        let id_correlacion = aleatorio_hex(6);
        let inicio = Instant::now();
        let (codigo, cuerpo, cliente, herramienta) = f();
        let cuerpo = con_correlacion(cuerpo, &id_correlacion);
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
            let e = error("NO_ENCONTRADO", &format!("No existe {} {}.", p.metodo, ruta), "GET /v1 devuelve el OpenAPI con las rutas válidas (todas son POST /v1/<herramienta>).", None);
            return (404, e, None, None);
        };
        let cliente = {
            let cred = self.cred.lock().expect("credencial");
            cred.validar(token_bearer(p), ahora_s()).cloned()
        };
        let Some(cliente) = cliente else {
            let e = error("NO_AUTORIZADO", "Token ausente, vencido o de otra sesión de Calendario Z.", NO_AUTORIZADO_QUE_HACER, None);
            return (401, e, None, Some(nombre.into()));
        };
        let (codigo, cuerpo) = self.ejecutar(h, nombre, &cliente, p);
        (codigo, cuerpo, Some(cliente.nombre.clone()), Some(nombre.into()))
    }

    fn ejecutar(&self, h: &Value, nombre: &str, cliente: &Cliente, p: &Peticion) -> (u16, Value) {
        let alcance = herramientas::alcance(h);
        if !cliente.puede(alcance) {
            let que_hacer = if alcance == "borrar" {
                "No reintentes. Dile a la persona que, si quiere que borres, encienda 'Permitir que los agentes borren' en los ajustes de Calendario Z."
            } else {
                "No reintentes: este token no tiene ese permiso."
            };
            return (403, error("ALCANCE_INSUFICIENTE", &format!("El token no tiene el alcance '{alcance}'."), que_hacer, None));
        }
        let mut args = match serde_json::from_slice::<Value>(if p.cuerpo.is_empty() { b"{}" } else { &p.cuerpo }) {
            Ok(Value::Object(m)) => m,
            _ => {
                let e = error("PARAMETRO_INVALIDO", "El cuerpo no es un objeto JSON.", "Manda un objeto JSON con los parámetros de la herramienta (GET /v1 tiene el esquema).", Some(json!({ "campo": "cuerpo", "esperado": "objeto JSON" })));
                return (400, e);
            }
        };
        let clave_cuerpo = match args.remove("clave") {
            None => None,
            Some(Value::String(c)) => Some(c),
            Some(otro) => {
                let e = error("PARAMETRO_INVALIDO", "La clave no es un texto.", "Manda la clave como texto de 1 a 200 caracteres; repítela igual en un reintento.", Some(json!({ "campo": "clave", "recibido": otro, "esperado": "texto de 1 a 200 caracteres" })));
                return (400, e);
            }
        };
        let clave = p.cabecera("idempotency-key").map(String::from).or(clave_cuerpo).filter(|c| !c.is_empty());
        let escribe = herramientas::escribe(h);
        let ensayo = args.get("ensayar").and_then(Value::as_bool) == Some(true);
        let es_borrar = nombre == "sfcal_borrar";
        let confirmacion = args.get("confirmacion").and_then(Value::as_str).map(String::from);
        let paso1 = es_borrar && confirmacion.is_none();
        let gasta = escribe && !ensayo && !paso1;
        let mut ctx = json!({ "cliente": cliente.nombre, "modo_pruebas": self.modo_pruebas });

        let clave = if gasta {
            let Some(clave) = clave else {
                let e = error("PARAMETRO_INVALIDO", "Falta la cabecera Idempotency-Key.", "Manda una clave única por operación en la cabecera Idempotency-Key; repítela igual en un reintento.", Some(json!({ "campo": "Idempotency-Key", "esperado": "texto de 1 a 200 caracteres" })));
                return (400, e);
            };
            if clave.chars().count() > 200 {
                let e = error("PARAMETRO_INVALIDO", "La clave tiene más de 200 caracteres.", "Usa una clave más corta.", Some(json!({ "campo": "clave", "esperado": "1 a 200 caracteres" })));
                return (400, e);
            }
            let huella = sha256_hex(&format!("{nombre}\n{}", canonico(&Value::Object(args.clone()))));
            let decision = self.idem.lock().expect("idempotencia").reservar(&cliente.nombre, &clave, &huella, ahora_s());
            match decision {
                Decision::Reusada => return (409, error("CLAVE_REUSADA", "Esa clave ya se usó con otros argumentos.", "Usa una clave nueva para una operación distinta.", None)),
                Decision::EnCurso => return (409, error("EN_CURSO", "La misma clave sigue en curso.", "Espera unos segundos y repite con la misma clave.", None)),
                Decision::Guardado(v) => return self.repetida(v, &clave),
                Decision::Ejecutar => {}
            }
            ctx["semilla"] = Value::String(sha256_hex(&format!("{}\n{clave}", cliente.nombre)));
            Some(clave)
        } else {
            None
        };
        let terminar = |f: Final| {
            if let Some(c) = &clave {
                self.idem.lock().expect("idempotencia").terminar(&cliente.nombre, c, f);
            }
        };

        if let (true, Some(token)) = (es_borrar, &confirmacion) {
            let tipo = args.get("tipo").and_then(Value::as_str).unwrap_or("");
            let id = args.get("id").and_then(Value::as_str).unwrap_or("");
            let v = self.conf.lock().expect("confirmaciones").validar(token, &cliente.nombre, tipo, id, ahora_s());
            match v {
                Validacion::Requerida => {
                    terminar(Final::Liberar);
                    return (400, error("CONFIRMACION_REQUERIDA", "Ese token de confirmación no existe para este cliente.", "Llama primero sin `confirmacion`, muestra a la persona qué se borra y repite con el token.", None));
                }
                Validacion::Vencida => {
                    terminar(Final::Liberar);
                    return (400, error("CONFIRMACION_VENCIDA", "El token de confirmación venció (5 minutos) o es de otro id.", "Repite el paso 1.", None));
                }
                Validacion::Usado(r) => {
                    let mut r = r;
                    r["ya_borrado"] = Value::Bool(true);
                    if !ensayo {
                        terminar(Final::Hecho(r.clone()));
                    }
                    return self.repetida(r, clave.as_deref().unwrap_or(""));
                }
                Validacion::Valido { version } => ctx["version_vista"] = Value::String(version),
            }
        }
        if paso1 {
            ctx["paso"] = Value::from(1);
        }

        let carga = json!({ "herramienta": nombre, "args": Value::Object(args.clone()), "ctx": ctx });
        let Some(respuesta) = self.frontend.pedir(carga, ESPERA_FRONTEND) else {
            terminar(Final::Incierto);
            let cuerpo = json!({ "resultado": "incierto", "mensaje": "Calendario Z no respondió a tiempo.",
                "que_hacer": "Llama a sfcal_listar para ver si quedó; si no aparece, repite con la MISMA clave (nunca con otra)." });
            return (200, self.con_clave(cuerpo, clave.as_deref()));
        };
        let respuesta = match respuesta {
            v if v.get("error").and_then(|e| e.get("codigo")).and_then(Value::as_str).is_some() || v.get("ok").is_some_and(Value::is_object) => v,
            _ => error_interno("Calendario Z devolvió una respuesta que no se entiende."),
        };
        if let Some(e) = respuesta.get("error") {
            let codigo = e.get("codigo").and_then(Value::as_str).unwrap_or("ERROR_INTERNO").to_string();
            let cuerpo = json!({ "error": e });
            if codigo == "RECHAZO_REMOTO" {
                terminar(Final::Hecho(cuerpo.clone()));
            } else {
                terminar(Final::Liberar);
            }
            return (estado_http(&codigo), self.con_clave(cuerpo, clave.as_deref()));
        }
        let mut ok = respuesta.get("ok").cloned().unwrap_or(Value::Null);
        if paso1 && !ensayo {
            return (200, self.paso1(ok, &cliente.nombre));
        }
        if paso1 {
            if let Some(m) = ok.as_object_mut() {
                m.remove("_borrar");
            }
            return (200, ok);
        }
        let resultado = ok.get("resultado").and_then(Value::as_str).unwrap_or("").to_string();
        if gasta {
            if let Some(m) = ok.as_object_mut() {
                m.insert("repetida".into(), Value::Bool(false));
            }
        }
        match resultado.as_str() {
            "confirmado" => {
                terminar(Final::Hecho(ok.clone()));
                if let (true, Some(token)) = (es_borrar && !ensayo, &confirmacion) {
                    self.conf.lock().expect("confirmaciones").gastar(token, ok.clone());
                }
            }
            "incierto" => terminar(Final::Incierto),
            _ => terminar(Final::Liberar),
        }
        (200, self.con_clave(ok, clave.as_deref()))
    }

    fn con_clave(&self, mut v: Value, clave: Option<&str>) -> Value {
        if let (Some(c), Some(m)) = (clave, v.as_object_mut()) {
            m.insert("clave".into(), Value::String(c.into()));
        }
        v
    }

    fn repetida(&self, mut v: Value, clave: &str) -> (u16, Value) {
        let codigo = codigo_de(&v).map(estado_http).unwrap_or(200);
        if let Some(m) = v.as_object_mut() {
            if !m.contains_key("error") {
                m.insert("repetida".into(), Value::Bool(true));
            }
            m.remove("id_correlacion");
        }
        (codigo, self.con_clave(v, Some(clave).filter(|c| !c.is_empty())))
    }

    fn paso1(&self, mut ok: Value, cliente: &str) -> Value {
        let b = ok.as_object_mut().and_then(|m| m.remove("_borrar")).unwrap_or(Value::Null);
        let (tipo, id, version) = (b["tipo"].as_str().unwrap_or(""), b["id"].as_str().unwrap_or(""), b["version"].as_str().unwrap_or(""));
        let token = self.conf.lock().expect("confirmaciones").emitir(cliente, tipo, id, version, ahora_s());
        let mut m = ok.as_object().cloned().unwrap_or_else(Map::new);
        m.insert("paso".into(), Value::from(1));
        m.insert("confirmacion".into(), Value::String(token));
        m.insert("vence_en_s".into(), Value::from(super::confirmaciones::VIDA_S));
        m.insert("que_hacer".into(), Value::String(
            "Todavía no se borró nada. Muéstrale a la persona qué se borraría (se_borraria) y, solo si lo aprueba, llama otra vez a sfcal_borrar con el mismo tipo e id y confirmacion igual a este token (vence en 5 minutos).".into(),
        ));
        Value::Object(m)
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
            self.cargas.lock().unwrap().push(carga);
            let mut r = self.respuestas.lock().unwrap();
            if r.is_empty() { Some(json!({ "ok": { "resultado": "confirmado" } })) } else { r.remove(0) }
        }
    }

    fn nucleo(borrar: bool, respuestas: Vec<Option<Value>>) -> (Nucleo, String, Arc<Mutex<Vec<Value>>>) {
        let cred = Credencial::nueva(1, borrar, ahora_s());
        let token = cred.clientes[0].token.clone();
        let cargas = Arc::new(Mutex::new(vec![]));
        let f = Falso { respuestas: Mutex::new(respuestas), cargas: cargas.clone() };
        let n = Nucleo::nuevo(std::env::temp_dir(), cred, Idempotencia::en_memoria(), Confirmaciones::en_memoria(), false, Box::new(f), false);
        (n, token, cargas)
    }

    fn pet(token: &str, ruta: &str, clave: Option<&str>, cuerpo: Value) -> Peticion {
        let mut cabeceras = HashMap::new();
        cabeceras.insert("authorization".into(), format!("Bearer {token}"));
        if let Some(c) = clave {
            cabeceras.insert("idempotency-key".into(), c.into());
        }
        Peticion { metodo: "POST".into(), ruta: ruta.into(), cabeceras, cuerpo: cuerpo.to_string().into_bytes() }
    }

    #[test]
    fn openapi_sin_token_y_lo_demas_pide_token() {
        let (n, _, _) = nucleo(false, vec![]);
        let (c, v) = n.atender(&Peticion { metodo: "GET".into(), ruta: "/v1".into(), ..Default::default() });
        assert_eq!(c, 200);
        assert_eq!(v["openapi"], "3.1.0");
        assert!(v["id_correlacion"].is_string());
        let (c, v) = n.atender(&pet("malo", "/v1/sfcal_estado", None, json!({})));
        assert_eq!((c, v["error"]["codigo"].as_str()), (401, Some("NO_AUTORIZADO")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().contains("api.json"));
        let (c, v) = n.atender(&pet("x", "/v1/nada", None, json!({})));
        assert_eq!((c, v["error"]["codigo"].as_str()), (404, Some("NO_ENCONTRADO")));
    }

    #[test]
    fn escribir_exige_clave_y_la_misma_clave_no_escribe_dos_veces() {
        let (n, t, cargas) = nucleo(false, vec![Some(json!({ "ok": { "resultado": "confirmado", "evento": { "id": "e1" } } }))]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", None, json!({ "titulo": "a" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (400, Some("PARAMETRO_INVALIDO")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("k1"), json!({ "titulo": "a" })));
        assert_eq!((c, v["resultado"].as_str(), v["repetida"].as_bool(), v["clave"].as_str()), (200, Some("confirmado"), Some(false), Some("k1")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("k1"), json!({ "titulo": "a" })));
        assert_eq!((c, v["repetida"].as_bool(), v["evento"]["id"].as_str()), (200, Some(true), Some("e1")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("k1"), json!({ "titulo": "b" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (409, Some("CLAVE_REUSADA")));
        assert_eq!(cargas.lock().unwrap().len(), 1);
        let semilla = cargas.lock().unwrap()[0]["ctx"]["semilla"].as_str().unwrap().to_string();
        assert_eq!(semilla, sha256_hex("mcp\nk1"));
    }

    #[test]
    fn una_clave_que_no_es_texto_es_parametro_invalido_y_no_llega_a_la_app() {
        let (n, t, cargas) = nucleo(false, vec![]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", None, json!({ "titulo": "a", "clave": 7 })));
        assert_eq!((c, v["error"]["codigo"].as_str(), v["error"]["detalles"]["campo"].as_str()), (400, Some("PARAMETRO_INVALIDO"), Some("clave")));
        assert!(cargas.lock().unwrap().is_empty());
    }

    #[test]
    fn un_error_interno_de_la_app_es_error_interno_y_libera_la_clave() {
        let (n, t, _) = nucleo(false, vec![
            Some(json!({ "error": { "codigo": "ERROR_INTERNO", "mensaje": "m", "que_hacer": "q" } })),
            Some(json!({ "error": { "mensaje": "sin código" } })),
            Some(json!({ "ok": { "resultado": "confirmado" } })),
        ]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", Some("k"), json!({ "titulo": "a" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (500, Some("ERROR_INTERNO")));
        let (c, _) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", Some("k"), json!({ "titulo": "a" })));
        assert_eq!(c, 500);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", Some("k"), json!({ "titulo": "a" })));
        assert_eq!((c, v["repetida"].as_bool()), (200, Some(false)));
    }

    #[test]
    fn un_ensayo_no_gasta_la_clave_y_un_error_de_parametros_la_libera() {
        let (n, t, _) = nucleo(false, vec![
            Some(json!({ "ok": { "ensayo": true } })),
            Some(json!({ "error": { "codigo": "PARAMETRO_INVALIDO", "mensaje": "m", "que_hacer": "q" } })),
            Some(json!({ "ok": { "resultado": "confirmado" } })),
        ]);
        let (c, _) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", None, json!({ "titulo": "a", "ensayar": true })));
        assert_eq!(c, 200);
        let (c, _) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", Some("k"), json!({ "titulo": "a", "prioridad": 9 })));
        assert_eq!(c, 400);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_tarea", Some("k"), json!({ "titulo": "a" })));
        assert_eq!((c, v["repetida"].as_bool()), (200, Some(false)));
    }

    #[test]
    fn incierto_permite_repetir_y_rechazo_remoto_queda_guardado() {
        let (n, t, cargas) = nucleo(false, vec![
            None,
            Some(json!({ "ok": { "resultado": "confirmado" } })),
            Some(json!({ "error": { "codigo": "RECHAZO_REMOTO", "mensaje": "m", "que_hacer": "q", "detalles": { "resultado": "rechazado" } } })),
        ]);
        let (_, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("k"), json!({ "titulo": "a" })));
        assert_eq!(v["resultado"], "incierto");
        let (_, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("k"), json!({ "titulo": "a" })));
        assert_eq!(v["resultado"], "confirmado");
        let (c, _) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("r"), json!({ "titulo": "x" })));
        assert_eq!(c, 422);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_crear_evento", Some("r"), json!({ "titulo": "x" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (422, Some("RECHAZO_REMOTO")));
        assert_eq!(cargas.lock().unwrap().len(), 3);
    }

    #[test]
    fn borrar_pide_alcance_y_va_en_dos_pasos() {
        let (n, t, _) = nucleo(false, vec![]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", None, json!({ "tipo": "evento", "id": "e1" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (403, Some("ALCANCE_INSUFICIENTE")));
        assert!(v["error"]["que_hacer"].as_str().unwrap().contains("Permitir que los agentes borren"));

        let paso1 = json!({ "ok": { "se_borraria": { "titulo": "x" }, "_borrar": { "tipo": "evento", "id": "e1", "version": "v1" } } });
        let (n, t, cargas) = nucleo(true, vec![Some(paso1), Some(json!({ "ok": { "resultado": "confirmado", "ya_borrado": false } }))]);
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", None, json!({ "tipo": "evento", "id": "e1" })));
        assert_eq!((c, v["paso"].as_u64()), (200, Some(1)));
        assert!(v.get("_borrar").is_none());
        let token = v["confirmacion"].as_str().unwrap().to_string();
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", Some("k"), json!({ "tipo": "evento", "id": "e1", "confirmacion": "conf-malo" })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (400, Some("CONFIRMACION_REQUERIDA")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", Some("k2"), json!({ "tipo": "evento", "id": "otro", "confirmacion": token })));
        assert_eq!((c, v["error"]["codigo"].as_str()), (400, Some("CONFIRMACION_VENCIDA")));
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", Some("k3"), json!({ "tipo": "evento", "id": "e1", "confirmacion": token })));
        assert_eq!((c, v["resultado"].as_str()), (200, Some("confirmado")));
        assert_eq!(cargas.lock().unwrap()[1]["ctx"]["version_vista"], "v1");
        let (c, v) = n.atender(&pet(&t, "/v1/sfcal_borrar", Some("k4"), json!({ "tipo": "evento", "id": "e1", "confirmacion": token })));
        assert_eq!((c, v["ya_borrado"].as_bool(), v["repetida"].as_bool()), (200, Some(true), Some(true)));
        assert_eq!(cargas.lock().unwrap().len(), 2);
    }
}
