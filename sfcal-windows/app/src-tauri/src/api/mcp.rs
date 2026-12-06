use super::comun::{aleatorio_hex, ahora_s, canonico, escribir_json, leer_json, sha256_hex};
use super::credencial::{leer_cliente, Leida};
use super::herramientas;
use super::http::pedir;
use super::nucleo::{error, error_interno, REGISTRO};
use serde_json::{json, Map, Value};
use std::io::{BufRead, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

pub const ARG: &str = "--mcp";
pub const CLAVES: &str = "mcp-claves.json";
const VENTANA_CLAVE_S: u64 = 10 * 60;
const ESPERA_APP: Duration = Duration::from_secs(20);
const ESPERA_MAXIMA: Duration = Duration::from_secs(70);

enum Llamada {
    Respuesta(u16, Value),
    SinApp,
    SinRespuesta,
}
const VERSIONES: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

pub trait Abridor {
    fn abrir(&self) -> Option<u32>;
}

pub struct AbrirExe {
    pub args: Vec<String>,
}

impl Abridor for AbrirExe {
    fn abrir(&self) -> Option<u32> {
        let exe = std::env::current_exe().ok()?;
        let resto: Vec<&String> = self.args.iter().skip(1).filter(|a| *a != ARG).collect();
        let hijo = std::process::Command::new(exe)
            .args(resto)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .ok()?;
        Some(hijo.id())
    }
}

pub struct Servidor<'a> {
    dir: PathBuf,
    abridor: &'a dyn Abridor,
    conexion: Option<Leida>,
}

fn viva(l: &Leida) -> bool {
    pedir(l.puerto, "GET", "/v1", &[], b"", Duration::from_secs(3)).map(|r| r.codigo == 200).unwrap_or(false)
}

fn info_servidor(nombre: &str) -> Value {
    json!({ "name": nombre, "version": env!("CARGO_PKG_VERSION") })
}

fn aviso(texto: &str) {
    let _ = writeln!(std::io::stderr(), "[sfcal-mcp] {texto}");
}

impl<'a> Servidor<'a> {
    pub fn nuevo(dir: PathBuf, abridor: &'a dyn Abridor) -> Self {
        Servidor { dir, abridor, conexion: None }
    }

    fn conectar(&mut self, limite: Instant) -> bool {
        if let Some(l) = leer_cliente(&self.dir, "mcp").filter(viva) {
            self.conexion = Some(l);
            return true;
        }
        match self.abridor.abrir() {
            Some(pid) => aviso(&format!("abrí Calendario Z (PID {pid})")),
            None => return false,
        }
        let fin = (Instant::now() + ESPERA_APP).min(limite);
        while Instant::now() < fin {
            std::thread::sleep(Duration::from_millis(300));
            if let Some(l) = leer_cliente(&self.dir, "mcp").filter(viva) {
                self.conexion = Some(l);
                return true;
            }
        }
        false
    }

    fn post(&mut self, ruta: &str, cuerpo: &Value, clave: Option<&str>, limite: Instant) -> Llamada {
        for intento in 0..2 {
            if self.conexion.is_none() && !self.conectar(limite) {
                return Llamada::SinApp;
            }
            let Some(l) = self.conexion.as_ref() else { return Llamada::SinApp };
            let espera = limite.saturating_duration_since(Instant::now());
            if espera.is_zero() {
                return Llamada::SinRespuesta;
            }
            let auth = format!("Bearer {}", l.token);
            let mut cab: Vec<(&str, &str)> = vec![("Authorization", &auth), ("Content-Type", "application/json")];
            if let Some(c) = clave {
                cab.push(("Idempotency-Key", c));
            }
            let r = match pedir(l.puerto, "POST", ruta, &cab, cuerpo.to_string().as_bytes(), espera) {
                Ok(r) => r,
                Err(e) if matches!(e.kind(), std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock) => return Llamada::SinRespuesta,
                Err(_) => {
                    self.conexion = None;
                    continue;
                }
            };
            let v: Value = serde_json::from_slice(&r.cuerpo).unwrap_or(Value::Null);
            if r.codigo == 401 && intento == 0 {
                self.conexion = leer_cliente(&self.dir, "mcp");
                continue;
            }
            return Llamada::Respuesta(r.codigo, v);
        }
        Llamada::SinApp
    }

    fn version(&mut self, args: &Map<String, Value>, limite: Instant) -> String {
        let cuerpo = json!({ "tipo": args.get("tipo"), "id": args.get("id") });
        match self.post("/v1/_version", &cuerpo, None, limite) {
            Llamada::Respuesta(200, v) => v["version"].as_str().unwrap_or("").to_string(),
            _ => String::new(),
        }
    }

    fn clave(&mut self, herramienta: &str, args: &Map<String, Value>, limite: Instant) -> String {
        let version = if matches!(herramienta, "sfcal_cambiar" | "sfcal_borrar") { self.version(args, limite) } else { String::new() };
        let huella = sha256_hex(&format!("{herramienta}\n{}\n{version}", canonico(&Value::Object(args.clone()))));
        clave_en_ventana(&self.dir.join(CLAVES), &huella, ahora_s())
    }

    fn propio(&self, nombre: &str, mut v: Value) -> Value {
        let id = aleatorio_hex(6);
        let linea = json!({ "t": ahora_s(), "id_correlacion": id, "cliente": "mcp", "origen": "servidor-mcp", "herramienta": nombre, "codigo": v["error"]["codigo"], "resultado": v.get("resultado") });
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(self.dir.join(REGISTRO)) {
            let _ = writeln!(f, "{linea}");
        }
        v["id_correlacion"] = Value::String(id);
        resultado(v)
    }

    pub fn llamar(&mut self, nombre: &str, argumentos: Value) -> Value {
        let Some(h) = herramientas::buscar(nombre).filter(|h| h.get("interna").and_then(Value::as_bool) != Some(true)) else {
            return self.propio(nombre, error("PARAMETRO_DESCONOCIDO", &format!("No existe la herramienta {nombre}."), "Llama a tools/list y usa uno de esos nombres.", None));
        };
        let mut args = match argumentos {
            Value::Object(m) => m,
            Value::Null => Map::new(),
            _ => return self.propio(nombre, error("PARAMETRO_INVALIDO", "Los argumentos no son un objeto.", "Manda los argumentos como un objeto JSON.", None)),
        };
        let limite = Instant::now() + ESPERA_MAXIMA;
        let dada = match args.remove("clave") {
            None => None,
            Some(Value::String(c)) => Some(c),
            Some(otro) => {
                return self.propio(nombre, error("PARAMETRO_INVALIDO", "La clave no es un texto.", "Manda la clave como texto de 1 a 200 caracteres, u omítela y el servidor la genera.", Some(json!({ "campo": "clave", "recibido": otro, "esperado": "texto de 1 a 200 caracteres" }))));
            }
        };
        let ensayo = args.get("ensayar").and_then(Value::as_bool) == Some(true);
        let paso1 = nombre == "sfcal_borrar" && !args.contains_key("confirmacion");
        let escribe = herramientas::escribe(h) && !ensayo && !paso1;
        let clave = if escribe { Some(dada.unwrap_or_else(|| self.clave(nombre, &args, limite))) } else { None };
        match self.post(&format!("/v1/{nombre}"), &Value::Object(args), clave.as_deref(), limite) {
            Llamada::Respuesta(401, _) => self.propio(nombre, error("NO_AUTORIZADO", "Calendario Z no acepta la conexión.", "Dile a la persona que Calendario Z no acepta la conexión; que cierre y abra Calendario Z.", None)),
            Llamada::Respuesta(_, v) if v.is_object() => resultado(v),
            Llamada::Respuesta(..) => self.propio(nombre, error_interno("Calendario Z devolvió una respuesta que no se entiende.")),
            Llamada::SinRespuesta if escribe => self.propio(nombre, json!({
                "resultado": "incierto", "mensaje": "Calendario Z no respondió a tiempo.",
                "que_hacer": "Llama a sfcal_listar para ver si quedó; si no aparece, repite con la MISMA clave (nunca con otra).",
                "clave": clave,
            })),
            Llamada::SinRespuesta => self.propio(nombre, error_interno("Calendario Z no respondió a tiempo.")),
            Llamada::SinApp => self.propio(nombre, error("APP_CERRADA", "Calendario Z no está abierta y no se pudo abrir.", "Abre Calendario Z en el equipo y repite la llamada; no reintentes en bucle.", None)),
        }
    }
}

pub fn clave_en_ventana(ruta: &Path, huella: &str, ahora: u64) -> String {
    let mut m = leer_json(ruta).and_then(|v| v.as_object().cloned()).unwrap_or_default();
    m.retain(|_, e| e.get("creado").and_then(Value::as_u64).is_some_and(|c| c + VENTANA_CLAVE_S > ahora));
    if let Some(c) = m.get(huella).and_then(|e| e.get("clave")).and_then(Value::as_str) {
        return c.to_string();
    }
    let clave = format!("mcp-{}", aleatorio_hex(16));
    m.insert(huella.into(), json!({ "clave": clave, "creado": ahora }));
    let _ = escribir_json(ruta, &Value::Object(m));
    clave
}

fn resultado(v: Value) -> Value {
    let es_error = v.get("error").is_some();
    json!({ "content": [{ "type": "text", "text": v.to_string() }], "structuredContent": v, "isError": es_error })
}

fn respuesta(id: &Value, r: Result<Value, (i64, String)>) -> Value {
    match r {
        Ok(v) => json!({ "jsonrpc": "2.0", "id": id, "result": v }),
        Err((code, message)) => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }),
    }
}

impl<'a> Servidor<'a> {
    pub fn mensaje(&mut self, linea: &str) -> Option<Value> {
        let Ok(m) = serde_json::from_str::<Value>(linea) else {
            return Some(respuesta(&Value::Null, Err((-32700, "JSON no válido".into()))));
        };
        let id = m.get("id").cloned()?;
        let metodo = m.get("method").and_then(Value::as_str).unwrap_or("");
        let params = m.get("params").cloned().unwrap_or(Value::Null);
        let r = match metodo {
            "initialize" => {
                let pedida = params.get("protocolVersion").and_then(Value::as_str).unwrap_or("");
                let version = VERSIONES.iter().find(|v| **v == pedida).copied().unwrap_or(VERSIONES[0]);
                Ok(json!({
                    "protocolVersion": version,
                    "capabilities": { "tools": { "listChanged": false } },
                    "serverInfo": info_servidor(crate::marca::nombre()),
                    "instructions": "Calendario de Google y tareas de Todoist de la persona, a través de Calendario Z abierto en su equipo. Empieza por sfcal_estado. Borrar va en dos pasos y exige que la persona lo permita en los ajustes."
                }))
            }
            "ping" => Ok(json!({})),
            "tools/list" => Ok(json!({ "tools": herramientas::herramientas_mcp() })),
            "tools/call" => {
                let nombre = params.get("name").and_then(Value::as_str).unwrap_or("").to_string();
                Ok(self.llamar(&nombre, params.get("arguments").cloned().unwrap_or(Value::Null)))
            }
            otro => Err((-32601, format!("Método no soportado: {otro}"))),
        };
        Some(respuesta(&id, r))
    }
}

pub fn correr(dir: PathBuf, args: &[String]) -> i32 {
    let abridor = AbrirExe { args: args.to_vec() };
    let mut s = Servidor::nuevo(dir, &abridor);
    let entrada = std::io::stdin();
    let mut salida = std::io::stdout();
    for linea in entrada.lock().lines() {
        let Ok(linea) = linea else { break };
        if linea.trim().is_empty() {
            continue;
        }
        if let Some(r) = s.mensaje(&linea) {
            if writeln!(salida, "{r}").and_then(|_| salida.flush()).is_err() {
                break;
            }
        }
    }
    0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    struct NoAbre;
    impl Abridor for NoAbre {
        fn abrir(&self) -> Option<u32> {
            None
        }
    }

    #[test]
    fn el_serverinfo_de_cada_marca_es_su_productname() {
        let marcas: serde_json::Value = serde_json::from_str(include_str!("../../../src/features/marca/marcas.json")).unwrap();
        let configs = [("interna", include_str!("../../tauri.conf.json"))];
        for (marca, conf) in configs {
            let product: serde_json::Value = serde_json::from_str(conf).unwrap();
            let nombre = marcas[marca]["nombre"].as_str().unwrap();
            assert_eq!(product["productName"], nombre);
            assert_eq!(info_servidor(nombre)["name"], nombre);
        }
        let d = CarpetaTemporal::nueva("mcp-marca");
        let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}"#).unwrap();
        assert_eq!(r["result"]["serverInfo"]["name"], crate::marca::nombre());
    }

    #[test]
    fn initialize_y_tools_list() {
        let d = CarpetaTemporal::nueva("mcp");
        let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}"#).unwrap();
        assert_eq!(r["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(r["result"]["serverInfo"]["name"], "Calendario Z");
        assert!(s.mensaje(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#).is_none());
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":"a","method":"tools/list"}"#).unwrap();
        assert_eq!(r["id"], "a");
        assert_eq!(r["result"]["tools"].as_array().unwrap().len(), 6);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":2,"method":"nada"}"#).unwrap();
        assert_eq!(r["error"]["code"], -32601);
        let r = s.mensaje("no es json").unwrap();
        assert_eq!(r["error"]["code"], -32700);
    }

    #[test]
    fn sin_app_y_sin_poder_abrirla_es_app_cerrada() {
        let d = CarpetaTemporal::nueva("mcp-cerrada");
        let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"sfcal_estado","arguments":{}}}"#).unwrap();
        assert_eq!(r["result"]["isError"], true);
        assert_eq!(r["result"]["structuredContent"]["error"]["codigo"], "APP_CERRADA");
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"_version","arguments":{}}}"#).unwrap();
        assert_eq!(r["result"]["structuredContent"]["error"]["codigo"], "PARAMETRO_DESCONOCIDO");
    }

    #[test]
    fn una_clave_que_no_es_texto_es_parametro_invalido() {
        let d = CarpetaTemporal::nueva("mcp-clave-numero");
        let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"sfcal_crear_tarea","arguments":{"titulo":"a","clave":7}}}"#).unwrap();
        assert_eq!(r["result"]["structuredContent"]["error"]["codigo"], "PARAMETRO_INVALIDO");
        assert_eq!(r["result"]["structuredContent"]["error"]["detalles"]["campo"], "clave");
    }

    #[test]
    fn un_error_que_fabrica_el_mcp_queda_en_api_registro_con_su_id_de_correlacion() {
        let casos = [
            ("sfcal_crear_tarea", r#"{"titulo":"a","clave":7}"#, "PARAMETRO_INVALIDO"),
            ("sfcal_nada", r#"{}"#, "PARAMETRO_DESCONOCIDO"),
            ("sfcal_estado", r#"{}"#, "APP_CERRADA"),
        ];
        for (herramienta, args, codigo) in casos {
            let d = CarpetaTemporal::nueva("mcp-registro");
            let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
            let r = s.mensaje(&format!(r#"{{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{{"name":"{herramienta}","arguments":{args}}}}}"#)).unwrap();
            let id = r["result"]["structuredContent"]["id_correlacion"].as_str().unwrap().to_string();
            let registro = std::fs::read_to_string(d.ruta().join(REGISTRO)).unwrap();
            let linea: Value = serde_json::from_str(registro.lines().last().unwrap()).unwrap();
            assert_eq!((linea["id_correlacion"].as_str(), linea["codigo"].as_str(), linea["origen"].as_str()), (Some(id.as_str()), Some(codigo), Some("servidor-mcp")), "{herramienta}");
        }
    }

    #[test]
    fn una_respuesta_que_no_es_objeto_es_error_interno_y_no_app_cerrada() {
        use crate::api::http::{escribir_respuesta, leer_peticion};
        let d = CarpetaTemporal::nueva("mcp-no-objeto");
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let puerto = l.local_addr().unwrap().port();
        std::fs::write(d.ruta().join(crate::api::credencial::ARCHIVO), json!({ "puerto": puerto, "clientes": [{ "nombre": "mcp", "token": "t" }] }).to_string()).unwrap();
        std::thread::spawn(move || {
            for f in l.incoming().flatten().take(2) {
                let p = leer_peticion(&f).unwrap();
                let cuerpo: &[u8] = if p.metodo == "GET" { b"{}" } else { b"[1,2]" };
                escribir_respuesta(&f, 200, cuerpo).unwrap();
            }
        });
        let mut s = Servidor::nuevo(d.ruta().to_path_buf(), &NoAbre);
        let r = s.mensaje(r#"{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"sfcal_estado","arguments":{}}}"#).unwrap();
        assert_eq!(r["result"]["structuredContent"]["error"]["codigo"], "ERROR_INTERNO");
    }

    #[test]
    fn la_espera_total_de_una_llamada_no_pasa_de_70_s() {
        assert!(ESPERA_MAXIMA <= Duration::from_secs(70));
        assert!(crate::api::nucleo::ESPERA_FRONTEND < ESPERA_MAXIMA);
    }

    #[test]
    fn la_clave_generada_se_reusa_10_minutos_desde_el_primer_intento_y_sobrevive_al_reinicio() {
        let d = CarpetaTemporal::nueva("mcp-claves");
        let ruta = d.ruta().join(CLAVES);
        let a = clave_en_ventana(&ruta, "h1", 1000);
        assert_eq!(clave_en_ventana(&ruta, "h1", 1000 + 599), a);
        assert_ne!(clave_en_ventana(&ruta, "h2", 1001), a);
        assert_ne!(clave_en_ventana(&ruta, "h1", 1000 + 600), a);
    }
}
