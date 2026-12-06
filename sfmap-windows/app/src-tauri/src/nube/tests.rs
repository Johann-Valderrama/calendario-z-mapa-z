use super::config::{self, Entorno, Modo, ModoPublico};
use super::error::Codigo;
use super::{tiempo, Estado};
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

const LLAVE: &str = "LLAVE-FALSA-NUBE-1";
const LLAVE_MRR: &str = "LLAVE-FALSA-MRR-1";
const DUENO: &str = "0a1b2c3d-0000-4000-8000-00000000abcd";
const PAGINA: &str = "11111111-1111-4111-8111-111111111111";

struct Temporal(PathBuf);

impl Drop for Temporal {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn temporal() -> Temporal {
    static N: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let p = std::env::temp_dir().join(format!("sfmap-nube-{}-{}-{nanos}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&p).unwrap();
    Temporal(p)
}

fn entorno(raiz: &Path, windows: bool) -> Entorno {
    let base = Some(raiz.as_os_str().to_owned());
    Entorno { windows, appdata: if windows { base.clone() } else { None }, home: if windows { None } else { base }, carpeta: "sfmap".into() }
}

fn escribir_env(e: &Entorno, texto: &str) {
    let ruta = e.ruta_env().unwrap();
    std::fs::create_dir_all(ruta.parent().unwrap()).unwrap();
    std::fs::write(ruta, texto).unwrap();
}

fn args(a: &[&str]) -> Vec<String> {
    std::iter::once("sfmap.exe").chain(a.iter().copied()).map(String::from).collect()
}

#[derive(Clone, Debug)]
struct Pedido {
    metodo: String,
    ruta: String,
    cabeceras: Vec<(String, String)>,
    cuerpo: String,
}

impl Pedido {
    fn cabecera(&self, n: &str) -> Option<&str> {
        self.cabeceras.iter().find(|(k, _)| k == n).map(|(_, v)| v.as_str())
    }
}

struct Servidor {
    base: String,
    pedidos: Arc<Mutex<Vec<Pedido>>>,
    parar: Arc<AtomicBool>,
    puerto: u16,
}

type Manejador = dyn Fn(&Pedido) -> (u16, String) + Send + Sync;

impl Servidor {
    fn nuevo(manejador: impl Fn(&Pedido) -> (u16, String) + Send + Sync + 'static) -> Self {
        let oyente = TcpListener::bind("127.0.0.1:0").unwrap();
        let puerto = oyente.local_addr().unwrap().port();
        let pedidos = Arc::new(Mutex::new(vec![]));
        let parar = Arc::new(AtomicBool::new(false));
        let manejador: Arc<Manejador> = Arc::new(manejador);
        let (p2, parar2) = (pedidos.clone(), parar.clone());
        std::thread::spawn(move || {
            for conexion in oyente.incoming() {
                if parar2.load(Ordering::SeqCst) {
                    break;
                }
                let Ok(conexion) = conexion else { continue };
                let (p3, m) = (p2.clone(), manejador.clone());
                std::thread::spawn(move || atender(conexion, p3, m));
            }
        });
        Self { base: format!("http://127.0.0.1:{puerto}"), pedidos, parar, puerto }
    }

    fn pedidos(&self) -> Vec<Pedido> {
        self.pedidos.lock().unwrap().clone()
    }
}

impl Drop for Servidor {
    fn drop(&mut self) {
        self.parar.store(true, Ordering::SeqCst);
        let _ = TcpStream::connect(("127.0.0.1", self.puerto));
    }
}

fn atender(mut c: TcpStream, pedidos: Arc<Mutex<Vec<Pedido>>>, manejador: Arc<Manejador>) {
    let mut buf = vec![];
    let mut trozo = [0u8; 4096];
    let fin = loop {
        let n = c.read(&mut trozo).unwrap_or(0);
        if n == 0 {
            return;
        }
        buf.extend_from_slice(&trozo[..n]);
        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
    };
    let cabecera = String::from_utf8_lossy(&buf[..fin]).to_string();
    let mut lineas = cabecera.split("\r\n");
    let mut primera = lineas.next().unwrap().split(' ');
    let (metodo, ruta) = (primera.next().unwrap().to_string(), primera.next().unwrap().to_string());
    let mut cabeceras = vec![];
    let mut largo = 0usize;
    for l in lineas {
        if let Some((k, v)) = l.split_once(':') {
            let k = k.to_lowercase();
            if k == "content-length" {
                largo = v.trim().parse().unwrap_or(0);
            }
            cabeceras.push((k, v.trim().to_string()));
        }
    }
    while buf.len() < fin + largo {
        let n = c.read(&mut trozo).unwrap_or(0);
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&trozo[..n]);
    }
    let pedido = Pedido { metodo, ruta, cabeceras, cuerpo: String::from_utf8_lossy(&buf[fin..]).to_string() };
    pedidos.lock().unwrap().push(pedido.clone());
    let (codigo, texto) = manejador(&pedido);
    let _ = write!(c, "HTTP/1.1 {codigo} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{texto}", texto.len());
}

fn esperar<T>(f: impl std::future::Future<Output = T>) -> T {
    tauri::async_runtime::block_on(f)
}

fn env_de_nube(url: &str) -> String {
    format!("TODOIST_API_TOKEN=otro\r\nMC_SUPABASE_URL={url}\r\nMC_SUPABASE_KEY={LLAVE}\r\nMC_USER_ID={DUENO}\r\n")
}

fn estado_de_nube(servidor: &Servidor, extra: &[&str]) -> (Temporal, Estado) {
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &env_de_nube(&servidor.base));
    let estado = Estado::resolver(&args(extra), e);
    assert!(matches!(estado.modo, Modo::Nube(_)));
    (t, estado)
}

#[derive(Default)]
struct Tablas {
    paginas: Vec<Value>,
    carpetas: Vec<Value>,
}

fn fila_por_pagina<'a>(t: &'a mut Tablas, ruta: &str) -> Option<&'a mut Value> {
    let id = ruta.split("page_id=eq.").nth(1)?.split('&').next()?.to_string();
    t.paginas.iter_mut().find(|p| p["page_id"] == id)
}

fn supabase_falso() -> Servidor {
    let tablas = Mutex::new(Tablas::default());
    Servidor::nuevo(move |p| {
        let mut t = tablas.lock().unwrap();
        let ok = |v: Value| (200, v.to_string());
        if p.cabecera("apikey") != Some(LLAVE) || p.cabecera("authorization") != Some(&format!("Bearer {LLAVE}")) {
            return (401, "sin llave".into());
        }
        let ruta = p.ruta.as_str();
        match (p.metodo.as_str(), ruta.split('?').next().unwrap()) {
            ("POST", "/rest/v1/draw") => {
                let mut f: Value = serde_json::from_str(&p.cuerpo).unwrap();
                f["page_id"] = json!(PAGINA);
                f["updated_at"] = json!("2026-12-05T00:00:00Z");
                t.paginas.push(f.clone());
                ok(json!([{"page_id": f["page_id"], "name": f["name"], "folder_id": f["folder_id"]}]))
            }
            ("POST", "/rest/v1/draw_folders") => {
                let mut f: Value = serde_json::from_str(&p.cuerpo).unwrap();
                f["id"] = json!(format!("22222222-2222-4222-8222-22222222222{}", t.carpetas.len()));
                t.carpetas.push(f.clone());
                ok(json!([{"id": f["id"], "name": f["name"], "parent_id": f["parent_id"]}]))
            }
            ("GET", "/rest/v1/draw") if ruta.contains("order=updated_at.desc") => {
                let filas: Vec<Value> = t.paginas.iter().filter(|f| f["is_deleted"] == false).cloned().collect();
                ok(Value::Array(filas))
            }
            ("GET", "/rest/v1/draw_folders") => ok(Value::Array(t.carpetas.clone())),
            ("GET", "/rest/v1/draw") => match fila_por_pagina(&mut t, ruta) {
                Some(f) => ok(json!([f.clone()])),
                None => ok(json!([])),
            },
            ("PATCH", "/rest/v1/draw") => {
                let cambios: Value = serde_json::from_str(&p.cuerpo).unwrap();
                let version_pedida = ruta.split("agent_version=eq.").nth(1).map(|v| v.split('&').next().unwrap().parse::<i64>().unwrap());
                let Some(f) = fila_por_pagina(&mut t, ruta) else { return ok(json!([])) };
                if let Some(v) = version_pedida {
                    if f["agent_version"].as_i64() != Some(v) {
                        return ok(json!([]));
                    }
                }
                for (k, v) in cambios.as_object().unwrap() {
                    f[k.as_str()] = v.clone();
                }
                ok(json!([f.clone()]))
            }
            ("PATCH", "/rest/v1/draw_folders") => ok(json!([{"id": "x"}])),
            ("DELETE", "/rest/v1/draw_folders") => ok(json!([])),
            _ => (404, "{}".into()),
        }
    })
}

#[test]
fn sin_env_o_con_solo_claves_ajenas_es_local_sin_cliente() {
    let t = temporal();
    let e = entorno(&t.0, true);
    let sin_archivo = Estado::resolver(&args(&[]), e.clone());
    assert!(matches!(sin_archivo.modo, Modo::Local));
    escribir_env(&e, "TODOIST_API_TOKEN=abc\r\n# MC_SUPABASE_URL=https://x.test\r\n");
    let otras = Estado::resolver(&args(&[]), e);
    for s in [&sin_archivo, &otras] {
        assert!(matches!(s.modo, Modo::Local));
        assert!(s.http.is_none() && s.sesion.is_none());
        assert_eq!(s.sesion().err().unwrap().codigo, Codigo::ModoLocal);
        assert_eq!(s.modo.publico(), ModoPublico::Local);
        assert_eq!(esperar(s.mrr()).fallo.unwrap(), "sin nube: el MRR solo se lee con la nube configurada");
    }
}

#[test]
fn local_y_local_dir_ganan_al_env_completo_y_no_abren_ninguna_conexion() {
    let servidor = supabase_falso();
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &format!("{}SF_SUPABASE_URL={}\r\nSF_SUPABASE_KEY={LLAVE_MRR}\r\n", env_de_nube(&servidor.base), servidor.base));
    for a in [vec!["--local"], vec!["--local-dir", "C:\\x"], vec!["--local-dir"]] {
        let estado = Estado::resolver(&args(&a), e.clone());
        assert!(matches!(estado.modo, Modo::Local), "{a:?}");
        assert!(estado.http.is_none() && estado.sesion.is_none());
        assert_eq!(estado.sesion().err().unwrap().codigo, Codigo::ModoLocal);
        assert!(esperar(estado.mrr()).filas.is_none());
    }
    assert_eq!(servidor.pedidos().len(), 0);
}

#[test]
fn el_env_se_lee_como_el_original_con_las_particularidades_de_windows() {
    let t = temporal();
    let e = entorno(&t.0, true);
    let casos = [
        (format!("\u{feff}MC_SUPABASE_URL=\"https://x.test/\"\r\n  MC_SUPABASE_KEY = 'k1'\r\nMC_SUPABASE_KEY='k2'\r\nMC_USER_ID={}\r\n", DUENO.to_uppercase()), Some(("https://x.test", "k2"))),
        (format!("# comentario\nMC_SUPABASE_URL=http://127.0.0.1:54321\nMC_SUPABASE_KEY=\"clave con espacio\"\nMC_USER_ID={DUENO}"), Some(("http://127.0.0.1:54321", "clave con espacio"))),
    ];
    for (texto, esperado) in casos {
        escribir_env(&e, &texto);
        match (config::resolver(&args(&[]), &e), esperado) {
            (Modo::Nube(c), Some((url, llave))) => {
                assert_eq!((c.url.as_str(), c.llave.as_str(), c.dueno.as_str()), (url, llave, DUENO));
            }
            (modo, otro) => panic!("{modo:?} frente a {otro:?}"),
        }
    }
}

#[test]
fn una_nube_a_medias_dice_que_falta_y_no_abre_otra_biblioteca_ni_toca_la_red() {
    let servidor = supabase_falso();
    let t = temporal();
    let e = entorno(&t.0, true);
    let u = servidor.base.as_str();
    let casos = [
        format!("MC_SUPABASE_URL={u}\n"),
        format!("MC_SUPABASE_KEY={LLAVE}\n"),
        format!("MC_USER_ID={DUENO}\n"),
        format!("MC_SUPABASE_URL={u}\nMC_SUPABASE_KEY={LLAVE}\n"),
        format!("MC_SUPABASE_URL={u}\nMC_SUPABASE_KEY=\nMC_USER_ID={DUENO}\n"),
        format!("MC_SUPABASE_URL={u}\nMC_SUPABASE_KEY={LLAVE}\nMC_USER_ID=no-es-uuid\n"),
        format!("MC_SUPABASE_URL={u}\nMC_SUPABASE_KEY={LLAVE}\nMC_USER_ID={}\n", DUENO.replace('-', "")),
        format!("MC_SUPABASE_URL=localhost:54321\nMC_SUPABASE_KEY={LLAVE}\nMC_USER_ID={DUENO}\n"),
        format!("MC_SUPABASE_URL=ftp://x.test\nMC_SUPABASE_KEY={LLAVE}\nMC_USER_ID={DUENO}\n"),
        format!("MC_SUPABASE_URL=\nMC_SUPABASE_KEY={LLAVE}\nMC_USER_ID={DUENO}\n"),
    ];
    for texto in casos {
        escribir_env(&e, &texto);
        let estado = Estado::resolver(&args(&[]), e.clone());
        let Modo::Incompleta(p) = &estado.modo else { panic!("deberia estar incompleta: {texto}") };
        assert!(p.contains("MC_SUPABASE_URL") && p.contains("MC_SUPABASE_KEY") && p.contains("MC_USER_ID") && p.contains("%APPDATA%\\sfmap\\env") && p.contains("--local"), "{p}");
        assert!(!p.contains(LLAVE));
        assert_eq!(estado.modo.publico(), ModoPublico::Incompleta { problema: p.clone() });
        let err = estado.sesion().err().unwrap();
        assert_eq!((err.codigo, err.mensaje.as_str()), (Codigo::NubeIncompleta, p.as_str()));
        assert!(estado.http.is_none() && esperar(estado.mrr()).filas.is_none());
    }
    assert_eq!(servidor.pedidos().len(), 0);
}

#[test]
fn la_ruta_del_env_en_mac_es_la_del_original() {
    let t = temporal();
    let e = entorno(&t.0, false);
    assert_eq!(e.ruta_env().unwrap(), t.0.join(".sfmap").join("env"));
    assert_eq!(e.rotulo_env(), "~/.sfmap/env");
    assert_eq!(entorno(&t.0, true).rotulo_env(), "%APPDATA%\\sfmap\\env");
}

#[test]
fn con_servidor_falso_completo_crea_guarda_y_lee_una_pagina_conservando_lo_que_no_conoce() {
    let servidor = supabase_falso();
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let s = estado.sesion().unwrap();
    let nueva = esperar(s.crear("Lienzo uno", None, None)).unwrap();
    assert_eq!((nueva.id.as_str(), nueva.nombre.as_str(), nueva.carpeta), (PAGINA, "Lienzo uno", None));
    let creada = servidor.pedidos().last().unwrap().clone();
    assert_eq!((creada.metodo.as_str(), creada.ruta.as_str()), ("POST", "/rest/v1/draw?select=page_id,name,folder_id"));
    assert_eq!(creada.cabecera("prefer"), Some("return=representation"));
    let cuerpo: Value = serde_json::from_str(&creada.cuerpo).unwrap();
    assert_eq!(
        (cuerpo["user_id"].as_str(), cuerpo["agent_version"].as_i64(), cuerpo["is_deleted"].as_bool(), cuerpo["page_elements"]["schemaVersion"].as_i64()),
        (Some(DUENO), Some(1), Some(false), Some(4))
    );

    let abierta = esperar(s.abrir(PAGINA)).unwrap();
    assert_eq!((abierta.version, abierta.nombre.as_str()), (1.0, "Lienzo uno"));
    assert_eq!(serde_json::from_str::<Value>(&abierta.documento).unwrap()["elements"], json!([]));

    {
        let mut filas = servidor.pedidos.lock().unwrap();
        filas.clear();
    }
    let con_regiones = format!(
        r#"{{"schemaVersion":4,"elements":[{{"id":"a","x":1e2,"w":0.10}}],"camera":{{"x":5,"y":6,"zoom":2}},"desconocida":"del cliente"}}"#
    );
    let nueva_version = esperar(s.guardar(PAGINA, 1.0, &con_regiones)).unwrap();
    assert_eq!(nueva_version, 2.0);
    let pedidos = servidor.pedidos();
    assert_eq!(pedidos.len(), 2);
    assert_eq!((pedidos[0].metodo.as_str(), pedidos[0].ruta.as_str()), ("GET", "/rest/v1/draw?page_id=eq.11111111-1111-4111-8111-111111111111&select=page_elements,agent_version"));
    assert_eq!((pedidos[1].metodo.as_str(), pedidos[1].ruta.as_str()), ("PATCH", "/rest/v1/draw?page_id=eq.11111111-1111-4111-8111-111111111111&agent_version=eq.1"));
    let enviado: Value = serde_json::from_str(&pedidos[1].cuerpo).unwrap();
    assert_eq!(enviado["agent_version"], 2);
    assert!(enviado["updated_at"].as_str().unwrap().ends_with('Z'));
    assert!(pedidos[1].cuerpo.contains(r#""x":1e2"#) && pedidos[1].cuerpo.contains(r#""w":0.10"#), "los numeros viajan con su texto");
    assert!(enviado["page_elements"].get("desconocida").is_none(), "solo schemaVersion, elements y camera salen del cliente");

    let leida = esperar(s.abrir(PAGINA)).unwrap();
    assert_eq!(leida.version, 2.0);
    let doc: Value = serde_json::from_str(&leida.documento).unwrap();
    assert_eq!((doc["elements"][0]["id"].as_str(), doc["camera"]["zoom"].as_i64(), doc["schemaVersion"].as_i64()), (Some("a"), Some(2), Some(4)));
    assert_eq!(esperar(s.version(PAGINA)).unwrap(), 2.0);

    for p in servidor.pedidos() {
        assert_eq!(p.cabecera("apikey"), Some(LLAVE));
        assert_eq!(p.cabecera("authorization"), Some(format!("Bearer {LLAVE}").as_str()));
    }
}

#[test]
fn guardar_conserva_las_claves_que_el_servidor_ya_tenia_y_el_conflicto_no_escribe() {
    let servidor = supabase_falso();
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let s = estado.sesion().unwrap();
    esperar(s.crear("L", None, Some(r#"{"schemaVersion":4,"elements":[],"regions":[{"id":"r1"}]}"#))).unwrap();
    assert_eq!(esperar(s.guardar(PAGINA, 1.0, r#"{"schemaVersion":4,"elements":[{"id":"z"}]}"#)).unwrap(), 2.0);
    let doc: Value = serde_json::from_str(&esperar(s.abrir(PAGINA)).unwrap().documento).unwrap();
    assert_eq!(doc["regions"], json!([{"id": "r1"}]));
    assert_eq!(doc["elements"], json!([{"id": "z"}]));

    let antes = servidor.pedidos().len();
    let e = esperar(s.guardar(PAGINA, 1.0, r#"{"elements":[]}"#)).unwrap_err();
    assert_eq!(e.codigo, Codigo::Conflicto);
    assert!(e.mensaje.contains("v2 vs v1") && e.mensaje.contains("recárgala"), "{}", e.mensaje);
    let nuevos = &servidor.pedidos()[antes..];
    assert_eq!(nuevos.len(), 1);
    assert_eq!(nuevos[0].metodo, "GET");
}

#[test]
fn cero_filas_escritas_es_un_error_y_no_un_exito() {
    let servidor = Servidor::nuevo(|p| {
        if p.metodo == "GET" {
            (200, r#"[{"page_elements":{"schemaVersion":4,"elements":[]},"agent_version":3}]"#.into())
        } else {
            (200, "[]".into())
        }
    });
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let e = esperar(estado.sesion().unwrap().guardar(PAGINA, 3.0, r#"{"elements":[]}"#)).unwrap_err();
    assert_eq!((e.codigo, e.mensaje.as_str()), (Codigo::SinEscritura, "no se escribió ninguna fila"));
    let e = esperar(estado.sesion().unwrap().renombrar_pagina(PAGINA, "n")).unwrap_err();
    assert_eq!(e.mensaje, "no se renombró ninguna página");
}

#[test]
fn solo_lectura_e_ids_invalidos_no_piden_nada() {
    let servidor = supabase_falso();
    let (_t, estado) = estado_de_nube(&servidor, &["--sin-guardar"]);
    let s = estado.sesion().unwrap();
    let e = esperar(s.guardar(PAGINA, 1.0, r#"{"elements":[]}"#)).unwrap_err();
    assert_eq!((e.codigo, e.mensaje.as_str()), (Codigo::SoloLectura, "modo solo lectura: no se escribe nada"));
    let largo = "a".repeat(65);
    for malo in ["", "a&user_id=eq.otro", "x=y", "a b", "../x", largo.as_str()] {
        assert_eq!(esperar(s.abrir(malo)).unwrap_err().codigo, Codigo::IdInvalido, "{malo}");
        assert_eq!(esperar(s.borrar_pagina(malo)).unwrap_err().codigo, Codigo::IdInvalido);
        assert_eq!(esperar(s.borrar_carpeta(malo)).unwrap_err().codigo, Codigo::IdInvalido);
    }
    assert_eq!(servidor.pedidos().len(), 0);
}

#[test]
fn listar_pide_lo_mismo_que_el_original_y_no_enseña_hojas_html_ni_borradas() {
    let servidor = Servidor::nuevo(|p| {
        if p.ruta.starts_with("/rest/v1/draw_folders") {
            return (500, "{}".into());
        }
        (
            200,
            json!([
                {"page_id": "p1", "name": "Uno", "folder_id": "c1", "settings": null},
                {"page_id": "p2", "name": "Hoja", "folder_id": null, "settings": {"htmlUrl": "https://x"}},
                {"page_id": "p3", "folder_id": null},
                {"name": "sin id"}
            ])
            .to_string(),
        )
    });
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let l = esperar(estado.sesion().unwrap().listar()).unwrap();
    let nombres: Vec<(&str, &str)> = l.paginas.iter().map(|p| (p.id.as_str(), p.nombre.as_str())).collect();
    assert_eq!(nombres, [("p1", "Uno"), ("p3", "Sin título")]);
    assert!(l.carpetas.is_empty());
    let rutas: Vec<String> = servidor.pedidos().iter().map(|p| p.ruta.clone()).collect();
    assert_eq!(
        rutas,
        [
            format!("/rest/v1/draw?user_id=eq.{DUENO}&is_deleted=eq.false&select=page_id,name,folder_id,settings&order=updated_at.desc"),
            format!("/rest/v1/draw_folders?user_id=eq.{DUENO}&select=id,name,parent_id&order=name"),
        ]
    );
}

#[test]
fn renombrar_mover_borrar_y_las_carpetas_siguen_las_peticiones_del_original() {
    let servidor = supabase_falso();
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let s = estado.sesion().unwrap();
    esperar(s.crear("L", None, None)).unwrap();
    let carpeta = esperar(s.crear_carpeta("C", Some("22222222-2222-4222-8222-222222222220"))).unwrap();
    assert_eq!((carpeta.nombre.as_str(), carpeta.madre.as_deref()), ("C", Some("22222222-2222-4222-8222-222222222220")));
    assert_eq!(esperar(s.renombrar_pagina(PAGINA, "Nuevo")).unwrap(), 1.0);
    esperar(s.mover_pagina(PAGINA, Some(&carpeta.id))).unwrap();
    esperar(s.mover_carpeta(&carpeta.id, None)).unwrap();
    esperar(s.renombrar_carpeta(&carpeta.id, "D")).unwrap();
    esperar(s.borrar_pagina(PAGINA)).unwrap();
    assert!(esperar(s.listar()).unwrap().paginas.is_empty());
    let antes = servidor.pedidos().len();
    esperar(s.borrar_carpeta(&carpeta.id)).unwrap();
    let nuevos: Vec<(String, String)> = servidor.pedidos()[antes..].iter().map(|p| (p.metodo.clone(), p.ruta.clone())).collect();
    let id = &carpeta.id;
    assert_eq!(
        nuevos,
        [
            ("PATCH".into(), format!("/rest/v1/draw_folders?parent_id=eq.{id}&select=id")),
            ("PATCH".into(), format!("/rest/v1/draw?folder_id=eq.{id}&select=page_id")),
            ("DELETE".into(), format!("/rest/v1/draw_folders?id=eq.{id}&select=id")),
        ]
    );
    let borrado = servidor.pedidos().into_iter().find(|p| p.ruta.contains("page_id=eq.") && p.cuerpo.contains("is_deleted")).unwrap();
    assert_eq!(serde_json::from_str::<Value>(&borrado.cuerpo).unwrap()["is_deleted"], true);
}

#[test]
fn un_error_del_servidor_se_dice_con_su_cuerpo_y_nunca_con_la_llave() {
    let servidor = Servidor::nuevo(|_| (401, format!(r#"{{"message":"llave invalida {LLAVE}"}}"#)));
    let (_t, estado) = estado_de_nube(&servidor, &[]);
    let e = esperar(estado.sesion().unwrap().listar()).unwrap_err();
    assert_eq!(e.codigo, Codigo::Rechazo);
    assert!(e.mensaje.starts_with("HTTP 401: ") && e.mensaje.contains("llave invalida ***") && !e.mensaje.contains(LLAVE), "{}", e.mensaje);
    let vacio = Servidor::nuevo(|_| (503, String::new()));
    let (_t2, estado2) = estado_de_nube(&vacio, &[]);
    let e2 = esperar(estado2.sesion().unwrap().abrir(PAGINA)).unwrap_err();
    assert_eq!((e2.codigo, e2.mensaje.as_str()), (Codigo::Io, "HTTP 503"));
}

fn servidor_crudo(respuesta: &'static str) -> String {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://127.0.0.1:{}", l.local_addr().unwrap().port());
    std::thread::spawn(move || {
        for c in l.incoming().flatten() {
            let mut c = c;
            let mut buf = [0u8; 4096];
            let _ = c.read(&mut buf);
            let _ = c.write_all(respuesta.as_bytes());
        }
    });
    url
}

fn guardar_contra(url: &str) -> super::error::ErrorNube {
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &env_de_nube(url));
    let estado = Estado::resolver(&args(&[]), e);
    esperar(estado.sesion().unwrap().renombrar_pagina(PAGINA, "x")).unwrap_err()
}

#[test]
fn la_nube_real_distingue_rechazo_4xx_limite_429_e_incierto_5xx_o_corte() {
    let e = guardar_contra(&servidor_crudo("HTTP/1.1 422 X\r\nContent-Length: 12\r\nConnection: close\r\n\r\nfila no vale"));
    assert_eq!(e.codigo, Codigo::Rechazo);
    assert_eq!(e.mensaje, "HTTP 422: fila no vale");
    let e = guardar_contra(&servidor_crudo("HTTP/1.1 429 X\r\nRetry-After: 7\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}"));
    assert_eq!(e.codigo, Codigo::Limite);
    assert!(e.mensaje.starts_with("HTTP 429: la nube limitó las peticiones; reintentar en 7 s."), "{}", e.mensaje);
    let e = guardar_contra(&servidor_crudo("HTTP/1.1 429 X\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}"));
    assert!(e.mensaje.contains("reintentar en 30 s"), "{}", e.mensaje);
    let e = guardar_contra(&servidor_crudo("HTTP/1.1 502 X\r\nContent-Length: 3\r\nConnection: close\r\n\r\nbad"));
    assert_eq!((e.codigo, e.mensaje.as_str()), (Codigo::Io, "bad"));
    let e = guardar_contra(&servidor_crudo(""));
    assert_eq!(e.codigo, Codigo::Io);
    assert!(e.mensaje.starts_with("sin conexión con la nube"), "{}", e.mensaje);
}

#[test]
fn un_servidor_caido_es_un_error_de_conexion_sin_la_llave() {
    let caido = {
        let s = Servidor::nuevo(|_| (200, "[]".into()));
        s.base.clone()
    };
    std::thread::sleep(std::time::Duration::from_millis(200));
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &env_de_nube(&caido));
    let estado = Estado::resolver(&args(&[]), e);
    let err = esperar(estado.sesion().unwrap().listar()).unwrap_err();
    assert_eq!(err.codigo, Codigo::Io);
    assert!(err.mensaje.starts_with("sin conexión con la nube") && !err.mensaje.contains(LLAVE), "{}", err.mensaje);
}

#[test]
fn el_modo_publico_no_lleva_la_llave_ni_el_debug() {
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &env_de_nube("https://proyecto.supabase.test/"));
    let m = config::resolver(&args(&[]), &e);
    let publico = serde_json::to_string(&m.publico()).unwrap();
    assert_eq!(publico, r#"{"tipo":"nube","anfitrion":"proyecto.supabase.test"}"#);
    assert!(!format!("{m:?}").contains(LLAVE) && !publico.contains(LLAVE));
    assert_eq!(serde_json::to_string(&ModoPublico::Local).unwrap(), r#"{"tipo":"local"}"#);
}

#[test]
fn el_mrr_sale_de_su_tabla_con_sus_propias_credenciales_y_dice_por_que_falla() {
    let servidor_mrr = Servidor::nuevo(|p| {
        if p.cabecera("apikey") != Some(LLAVE_MRR) {
            return (401, "no".into());
        }
        (200, r#"[{"date":"2026-12-04","mrr_cents":820000,"active_subs":400},{"date":"2026-12-03","mrr_cents":0,"active_subs":0},{"date":"2026-12-02","mrr_cents":null,"active_subs":null}]"#.into())
    });
    let nube = supabase_falso();
    let t = temporal();
    let e = entorno(&t.0, true);
    escribir_env(&e, &env_de_nube(&nube.base));
    let estado = Estado::resolver(&args(&[]), e.clone());
    assert_eq!(esperar(estado.mrr()).fallo.as_deref(), Some("sin credenciales de la nube"));
    escribir_env(&e, &format!("{}SF_SUPABASE_URL={}/\r\nSF_SUPABASE_KEY={LLAVE_MRR}\r\n", env_de_nube(&nube.base), servidor_mrr.base));
    let l = esperar(estado.mrr());
    assert_eq!(l.fallo, None);
    let filas = l.filas.unwrap();
    assert_eq!(filas.len(), 3);
    assert_eq!((filas[0].mrr_cents, filas[0].active_subs, filas[2].mrr_cents), (Some(820000.0), Some(400.0), None));
    let p = &servidor_mrr.pedidos()[0];
    assert_eq!((p.metodo.as_str(), p.ruta.as_str()), ("GET", "/rest/v1/daily_business_metrics?select=date,mrr_cents,active_subs&order=date.desc&limit=30"));
    assert_eq!(nube.pedidos().len(), 0);

    escribir_env(&e, &format!("{}SF_SUPABASE_URL={}\r\nSF_SUPABASE_KEY=otra\r\n", env_de_nube(&nube.base), servidor_mrr.base));
    let rechazo = esperar(estado.mrr());
    assert!(rechazo.filas.is_none() && rechazo.fallo.unwrap().contains("no"));
    let roto = Servidor::nuevo(|_| (200, r#"{"no":"es lista"}"#.into()));
    escribir_env(&e, &format!("{}SF_SUPABASE_URL={}\r\nSF_SUPABASE_KEY={LLAVE_MRR}\r\n", env_de_nube(&nube.base), roto.base));
    assert!(esperar(estado.mrr()).fallo.unwrap().contains("formato esperado"));
}

#[test]
fn la_hora_iso8601_es_la_de_utc() {
    for (s, texto) in [
        (0, "1970-01-01T00:00:00Z"),
        (951_782_400, "2000-02-29T00:00:00Z"),
        (1_780_000_000, "2026-05-28T20:26:40Z"),
        (1_796_522_400, "2026-12-06T02:00:00Z"),
        (4_107_542_399, "2100-02-28T23:59:59Z"),
        (-1, "1969-12-31T23:59:59Z"),
    ] {
        assert_eq!(tiempo::iso8601(s), texto);
    }
    assert!(tiempo::ahora().starts_with("20") && tiempo::ahora().ends_with('Z'));
}
