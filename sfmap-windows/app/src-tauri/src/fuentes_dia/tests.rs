use super::google::{self, Sesiones};
use super::http::{self, Bases};
use super::rutas::{token_todoist, Entorno};
use super::{sfcal, todoist};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

const SECRETO: &str = "SECRETO-FALSO-1";
const REFRESCO: &str = "REFRESCO-FALSO-1";
const TODOIST_DE_SFCAL: &str = "TOKEN-TODOIST-DE-SFCAL-FALSO";
const TODOIST_PROPIO: &str = "TOKEN-TODOIST-PROPIO-FALSO";

struct Temporal(PathBuf);

impl Drop for Temporal {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn temporal() -> Temporal {
    static N: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let p = std::env::temp_dir().join(format!("sfmap-fd-{}-{}-{nanos}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&p).unwrap();
    Temporal(p)
}

fn escribir(p: &Path, s: &str) {
    std::fs::create_dir_all(p.parent().unwrap()).unwrap();
    std::fs::write(p, s).unwrap();
}

fn huella(dir: &Path) -> String {
    fn recorrer(dir: &Path, base: &Path, salida: &mut Vec<String>) {
        let Ok(lista) = std::fs::read_dir(dir) else { return };
        for e in lista.flatten() {
            let p = e.path();
            if p.is_dir() {
                recorrer(&p, base, salida);
            } else {
                let h: String = Sha256::digest(std::fs::read(&p).unwrap()).iter().map(|b| format!("{b:02x}")).collect();
                salida.push(format!("{}={h}", p.strip_prefix(base).unwrap().display()));
            }
        }
    }
    let mut v = vec![];
    recorrer(dir, dir, &mut v);
    v.sort();
    v.join("\n")
}

#[derive(Clone, Debug)]
struct Pedido {
    metodo: String,
    ruta: String,
    autorizacion: Option<String>,
    cuerpo: String,
}

struct Servidor {
    base: String,
    pedidos: Arc<Mutex<Vec<Pedido>>>,
    parar: Arc<AtomicBool>,
    puerto: u16,
}

impl Servidor {
    fn nuevo(manejador: impl Fn(&Pedido) -> (u16, String) + Send + Sync + 'static) -> Self {
        let oyente = TcpListener::bind("127.0.0.1:0").unwrap();
        let puerto = oyente.local_addr().unwrap().port();
        let pedidos = Arc::new(Mutex::new(vec![]));
        let parar = Arc::new(AtomicBool::new(false));
        let manejador = Arc::new(manejador);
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

fn atender(mut c: TcpStream, pedidos: Arc<Mutex<Vec<Pedido>>>, manejador: Arc<dyn Fn(&Pedido) -> (u16, String) + Send + Sync>) {
    let mut buf = vec![];
    let mut trozo = [0u8; 4096];
    let fin_cabecera = loop {
        let n = c.read(&mut trozo).unwrap_or(0);
        if n == 0 {
            return;
        }
        buf.extend_from_slice(&trozo[..n]);
        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
    };
    let cabecera = String::from_utf8_lossy(&buf[..fin_cabecera]).to_string();
    let mut lineas = cabecera.split("\r\n");
    let mut primera = lineas.next().unwrap().split(' ');
    let (metodo, ruta) = (primera.next().unwrap().to_string(), primera.next().unwrap().to_string());
    let mut largo = 0usize;
    let mut autorizacion = None;
    for l in lineas {
        let minus = l.to_lowercase();
        if let Some(v) = minus.strip_prefix("content-length:") {
            largo = v.trim().parse().unwrap_or(0);
        }
        if minus.starts_with("authorization:") {
            autorizacion = Some(l["authorization:".len()..].trim().to_string());
        }
    }
    while buf.len() < fin_cabecera + largo {
        let n = c.read(&mut trozo).unwrap_or(0);
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&trozo[..n]);
    }
    let cuerpo = String::from_utf8_lossy(&buf[fin_cabecera..]).to_string();
    let pedido = Pedido { metodo, ruta, autorizacion, cuerpo };
    pedidos.lock().unwrap().push(pedido.clone());
    let (codigo, texto) = manejador(&pedido);
    let _ = write!(c, "HTTP/1.1 {codigo} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{texto}", texto.len());
}

fn esperar<T>(f: impl std::future::Future<Output = T>) -> T {
    tauri::async_runtime::block_on(f)
}

struct Escena {
    _t: Temporal,
    raiz: PathBuf,
    sfcal: PathBuf,
    entorno: Entorno,
    http: reqwest::Client,
    sesiones: Sesiones,
}

fn escena(windows: bool, carpeta: &str) -> Escena {
    let t = temporal();
    let raiz = t.0.clone();
    let sfcal = raiz.join(match (windows, carpeta) {
        (true, "sfmap") => "sfcal",
        (true, _) => "calendario-z",
        (false, "sfmap") => ".sfcal",
        (false, _) => ".calendario-z",
    });
    let base = Some(raiz.clone().into_os_string());
    let entorno = Entorno {
        windows,
        appdata: if windows { base.clone() } else { None },
        home: if windows { None } else { base },
        todoist_token: None,
        carpeta: carpeta.to_string(),
    };
    Escena { _t: t, raiz, sfcal, entorno, http: http::cliente(), sesiones: Sesiones::default() }
}

impl Escena {
    fn llave(&self, etiqueta: &str, extra: &str) {
        escribir(
            &self.sfcal.join(format!("token-{etiqueta}.json")),
            &format!(r#"{{"client_id":"id-{etiqueta}","client_secret":"{SECRETO}","refresh_token":"{REFRESCO}"{extra}}}"#),
        );
    }

    fn con_sfcal_intocable(&self) {
        escribir(&self.sfcal.join("todoist.token"), TODOIST_DE_SFCAL);
        escribir(&self.sfcal.join("prefs.json"), "{}");
    }

    fn google(&self, bases: &Bases) -> google::Lectura {
        let cx = google::Contexto { http: &self.http, entorno: &self.entorno, bases, sesiones: &self.sesiones };
        esperar(google::leer(&cx, "2026-11-30T00:00:00Z", "2027-01-19T00:00:00Z"))
    }

    fn todoist_cx<'a>(&'a self, bases: &'a Bases) -> todoist::Contexto<'a> {
        todoist::Contexto { http: &self.http, entorno: &self.entorno, bases }
    }
}

fn bases(g: &Servidor, t: &Servidor) -> Bases {
    let args = ["sfmap.exe", "--google-base", g.base.as_str(), "--todoist-base", t.base.as_str()].map(String::from);
    Bases::desde_args(&args)
}

fn sin_secretos(textos: &[String]) {
    for t in textos {
        for s in [SECRETO, REFRESCO, TODOIST_DE_SFCAL, TODOIST_PROPIO] {
            assert!(!t.contains(s), "el texto deja ver un secreto: {t}");
        }
    }
}

fn google_falso() -> Servidor {
    Servidor::nuevo(|p| {
        let ruta = p.ruta.as_str();
        if ruta == "/token" {
            return (200, r#"{"access_token":"ACCESO-FALSO","expires_in":3600}"#.into());
        }
        if ruta.starts_with("/calendar/v3/users/me/calendarList") {
            return (
                200,
                r##"{"items":[{"id":"a@x.com","summary":"Personal","backgroundColor":"#112233","primary":true,"accessRole":"owner"},{"id":"oculto@x.com","summary":"Oculto"},{"id":"b@x.com","summary":"Objetivo semana","summaryOverride":"Mi objetivo"}]}"##
                    .into(),
            );
        }
        if ruta.contains("/calendars/a%40x%2Ecom/events") {
            if ruta.contains("pageToken=P2") {
                return (200, r#"{"items":[{"id":"e2","summary":"Dos","start":{"dateTime":"2026-12-05T15:00:00Z"},"end":{"dateTime":"2026-12-05T16:00:00Z"}}]}"#.into());
            }
            return (
                200,
                r#"{"items":[{"id":"e1","summary":"Uno","start":{"dateTime":"2026-12-05T14:00:00Z"},"end":{"dateTime":"2026-12-05T15:00:00Z"}}],"nextPageToken":"P2"}"#.into(),
            );
        }
        if ruta.contains("/calendars/b%40x%2Ecom/events") {
            return (200, r#"{"items":[{"id":"e3","summary":"Todo el día","start":{"date":"2026-12-06"},"end":{"date":"2026-12-07"}}]}"#.into());
        }
        (404, "{}".into())
    })
}

#[test]
fn las_rutas_por_marca_y_sistema_son_las_del_contrato() {
    let casos = [
        (true, "sfmap", "sfcal", "%APPDATA%\\sfcal", "%APPDATA%\\sfmap\\env"),
        (true, "mapa-z", "calendario-z", "%APPDATA%\\calendario-z", "%APPDATA%\\mapa-z\\env"),
        (false, "sfmap", ".sfcal", "~/.sfcal", "~/.sfmap/env"),
        (false, "mapa-z", ".calendario-z", "~/.calendario-z", "~/.mapa-z/env"),
    ];
    for (windows, carpeta, nombre, rotulo, env) in casos {
        let e = escena(windows, carpeta);
        assert_eq!(e.entorno.dir_sfcal().unwrap(), e.raiz.join(nombre));
        assert_eq!(e.entorno.rotulo_sfcal(), rotulo);
        assert_eq!(e.entorno.rotulo_env_propio(), env);
        let propio = e.entorno.env_propio().unwrap();
        assert!(propio.starts_with(&e.raiz) && propio.ends_with("env"));
    }
}

#[test]
fn el_token_de_todoist_sale_del_entorno_y_si_no_del_env_propio() {
    let mut e = escena(true, "sfmap");
    assert_eq!(token_todoist(&e.entorno), None);
    let env = e.entorno.env_propio().unwrap();
    escribir(&env, "OTRA=1\r\nTODOIST_API_TOKEN=\"abc 123\"\r\n");
    assert_eq!(token_todoist(&e.entorno).as_deref(), Some("abc 123"));
    escribir(&env, "TODOIST_API_TOKEN=\nTODOIST_API_TOKEN=segunda\n");
    assert_eq!(token_todoist(&e.entorno), None);
    escribir(&env, "TODOIST_API_TOKEN='en-env'\r\n");
    assert_eq!(token_todoist(&e.entorno).as_deref(), Some("en-env"));
    e.entorno.todoist_token = Some("de-entorno".into());
    assert_eq!(token_todoist(&e.entorno).as_deref(), Some("de-entorno"));
    e.entorno.todoist_token = Some(String::new());
    assert_eq!(token_todoist(&e.entorno).as_deref(), Some("en-env"));
}

#[test]
fn las_cuentas_salen_en_orden_y_un_token_ilegible_cuenta_como_fallo_sin_mostrar_secretos() {
    let e = escena(true, "sfmap");
    e.llave("zeta", "");
    e.llave("alfa", r#","token_uri":"https://x.test/t","account":"a@x.com""#);
    escribir(&e.sfcal.join("token-roto.json"), "{no es json");
    escribir(&e.sfcal.join("token-sinrefresco.json"), r#"{"client_id":"a","client_secret":"SECRETO-DEL-OTRO"}"#);
    escribir(&e.sfcal.join("token-tipo.json"), r#"{"client_id":"a","client_secret":"b","refresh_token":"c","account":5}"#);
    escribir(&e.sfcal.join("otro.json"), "{}");
    let lista = sfcal::cuentas(&e.sfcal);
    let etiquetas: Vec<&str> = lista.iter().map(|c| c.etiqueta()).collect();
    assert_eq!(etiquetas, ["alfa", "roto", "sinrefresco", "tipo", "zeta"]);
    let motivos: Vec<String> = lista
        .iter()
        .filter_map(|c| match c {
            sfcal::Cuenta::Ilegible { motivo, .. } => Some(motivo.clone()),
            _ => None,
        })
        .collect();
    assert_eq!(motivos.len(), 3);
    assert!(motivos[0].contains("no es un JSON válido") && motivos[1].contains("falta refresh_token") && motivos[2].contains("account no es texto"));
    assert!(motivos.iter().all(|m| m.contains("vuelve a conectar la cuenta en Calendario Z")));
    sin_secretos(&motivos);
    assert!(sfcal::cuentas(&e.raiz.join("no-existe")).is_empty());
}

#[test]
fn el_resumen_de_cuentas_lista_etiquetas_y_cuenta_los_ocultos_sin_secretos() {
    let e = escena(true, "sfmap");
    e.llave("alfa", "");
    escribir(&e.sfcal.join("token-roto.json"), "{no es json");
    escribir(&e.sfcal.join("cache").join("state.json"), r#"{"hiddenCalendarIds":["a","b","c"]}"#);
    let r = sfcal::resumen_cuentas(Some(&e.sfcal));
    assert_eq!((r.cuentas, r.ocultos), (vec!["alfa".to_string(), "roto".to_string()], 3));
    assert_eq!(sfcal::resumen_cuentas(None), sfcal::ResumenCuentas { cuentas: vec![], ocultos: 0 });
}

#[test]
fn state_json_ausente_no_avisa_pero_roto_si() {
    let e = escena(true, "sfmap");
    escribir(&e.sfcal.join("otro"), "x");
    assert_eq!(sfcal::ocultos(&e.sfcal), (Default::default(), None));
    let estado = e.sfcal.join("cache").join("state.json");
    escribir(&estado, r#"{"hiddenCalendarIds":["a","b"],"events":{}}"#);
    let (ocultos, aviso) = sfcal::ocultos(&e.sfcal);
    assert_eq!((ocultos.len(), aviso), (2, None));
    escribir(&estado, r#"{"events":{}}"#);
    assert_eq!(sfcal::ocultos(&e.sfcal), (Default::default(), None));
    for roto in ["{no", "[]", r#"{"hiddenCalendarIds":"a"}"#, r#"{"hiddenCalendarIds":[1]}"#, ""] {
        escribir(&estado, roto);
        let (o, aviso) = sfcal::ocultos(&e.sfcal);
        assert!(o.is_empty(), "{roto}");
        assert!(aviso.unwrap().contains("ilegible"), "{roto}");
    }
}

#[test]
fn sin_sfcal_o_sin_cuentas_el_calendario_dice_sin_token_sin_pedir_nada_y_sin_crear_carpetas() {
    let g = google_falso();
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    let antes = huella(&e.raiz);
    let l = e.google(&b);
    assert!(l.valor.is_none() && l.calendarios.is_empty());
    assert_eq!(l.fallo.as_deref(), Some("sin token de Calendario Z en %APPDATA%\\sfcal"));
    assert!(!e.sfcal.exists());
    escribir(&e.sfcal.join("prefs.json"), "{}");
    let antes_con_carpeta = huella(&e.raiz);
    assert_ne!(antes, antes_con_carpeta);
    let l = e.google(&b);
    assert_eq!(l.fallo.as_deref(), Some("sin token de Calendario Z en %APPDATA%\\sfcal"));
    assert_eq!(huella(&e.raiz), antes_con_carpeta);
    assert!(g.pedidos().is_empty());
}

#[test]
fn el_calendario_lee_dos_paginas_respeta_los_ocultos_y_no_escribe_nada_en_sfcal() {
    let g = google_falso();
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    e.llave("personal", r#","token_uri":"http://127.0.0.1:1/otro","account":"p@x.com""#);
    e.con_sfcal_intocable();
    escribir(&e.sfcal.join("cache").join("state.json"), r#"{"hiddenCalendarIds":["oculto@x.com"]}"#);
    let antes = huella(&e.sfcal);
    let l = e.google(&b);
    assert_eq!(l.fallo, None);
    let ids: Vec<String> = serde_json::to_value(l.valor.as_ref().unwrap()).unwrap().as_array().unwrap().iter().map(|v| v["evento"]["id"].as_str().unwrap().to_string()).collect();
    assert_eq!(ids, ["e1", "e2", "e3"]);
    let cals = serde_json::to_value(&l.calendarios).unwrap();
    assert_eq!(cals.as_array().unwrap().len(), 2);
    assert_eq!(cals[0]["resumen"], "Personal");
    assert_eq!(cals[0]["colorFondo"], "#112233");
    assert_eq!(cals[0]["primario"], true);
    assert_eq!(cals[1]["resumen"], "Mi objetivo");
    assert_eq!(cals[1]["colorFondo"], "#8C27F1");
    assert_eq!(cals[1]["rol"], "reader");
    assert_eq!(huella(&e.sfcal), antes);
    let pedidos = g.pedidos();
    let posts: Vec<_> = pedidos.iter().filter(|p| p.metodo != "GET").collect();
    assert_eq!(posts.len(), 1);
    assert_eq!(posts[0].ruta, "/token");
    assert_eq!(posts[0].cuerpo, format!("client_id=id-personal&client_secret={SECRETO}&refresh_token={REFRESCO}&grant_type=refresh_token"));
    assert!(pedidos.iter().filter(|p| p.metodo == "GET").all(|p| p.autorizacion.as_deref() == Some("Bearer ACCESO-FALSO")));
    assert!(pedidos.iter().any(|p| p.ruta.contains("timeMin=2026-11-30T00:00:00Z") && p.ruta.contains("singleEvents=true") && p.ruta.contains("maxResults=250")));
    assert!(pedidos.iter().all(|p| !p.cuerpo.contains(TODOIST_DE_SFCAL) && p.autorizacion.as_deref() != Some(TODOIST_DE_SFCAL)));

    let n = pedidos.len();
    let otra = e.google(&b);
    assert!(otra.fallo.is_none());
    assert_eq!(g.pedidos().iter().filter(|p| p.metodo == "POST").count(), 1, "el access token se reusa mientras no venza");
    assert!(g.pedidos().len() > n);
}

#[test]
fn una_cuenta_que_falla_no_tumba_a_las_demas_y_el_fallo_dice_que_hacer() {
    let g = Servidor::nuevo(|p| {
        if p.ruta == "/token" && p.cuerpo.contains("client_id=id-mala") {
            return (400, format!(r#"{{"error":"invalid_grant","detalle":"{SECRETO}"}}"#));
        }
        if p.ruta == "/token" {
            return (200, r#"{"access_token":"ACCESO","expires_in":3600}"#.into());
        }
        if p.ruta.contains("calendarList") {
            return (200, r#"{"items":[{"id":"c1","summary":"Uno"}]}"#.into());
        }
        (200, r#"{"items":[{"id":"e1","summary":"X","start":{"dateTime":"2026-12-05T14:00:00Z"},"end":{"dateTime":"2026-12-05T15:00:00Z"}}]}"#.into())
    });
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    e.llave("buena", "");
    e.llave("mala", "");
    escribir(&e.sfcal.join("token-rota.json"), "{");
    let l = e.google(&b);
    assert_eq!(l.valor.as_ref().unwrap().len(), 1);
    let f = l.fallo.unwrap();
    assert!(f.contains("mala: HTTP 400: Google rechazó la llave de esa cuenta; vuelve a conectar la cuenta en Calendario Z"), "{f}");
    assert!(f.contains("rota: token-rota.json ilegible"), "{f}");
    assert!(!f.contains("buena:"));
    sin_secretos(&[f]);
}

#[test]
fn si_todas_las_cuentas_fallan_no_hay_valor_y_hay_motivo_por_cuenta() {
    let g = Servidor::nuevo(|_| (503, "{}".into()));
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    e.llave("a", "");
    escribir(&e.sfcal.join("token-b.json"), "x");
    let l = e.google(&b);
    assert!(l.valor.is_none());
    let f = l.fallo.unwrap();
    assert!(f.contains("a: HTTP 503: Google no responde por ahora") && f.contains("b: token-b.json ilegible"), "{f}");
}

#[test]
fn un_state_json_roto_avisa_sin_quitar_el_dato() {
    let g = google_falso();
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    e.llave("personal", "");
    escribir(&e.sfcal.join("cache").join("state.json"), "{roto");
    let l = e.google(&b);
    assert!(l.valor.is_some());
    assert!(l.fallo.unwrap().contains("cache/state.json de Calendario Z ilegible"));
}

#[test]
fn sin_red_el_motivo_es_legible_y_no_trae_la_llave() {
    let t = Servidor::nuevo(|_| (500, "{}".into()));
    let cerrado = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
    let args = ["sfmap.exe", "--google-base", &format!("http://127.0.0.1:{cerrado}"), "--todoist-base", t.base.as_str()].map(String::from);
    let b = Bases::desde_args(&args);
    let e = escena(true, "sfmap");
    e.llave("a", "");
    let l = e.google(&b);
    let f = l.fallo.unwrap();
    assert!(l.valor.is_none() && f.starts_with("a: sin conexión"), "{f}");
    sin_secretos(&[f]);
}

#[test]
fn las_bases_de_prueba_solo_valen_si_son_locales() {
    let reales = Bases::reales();
    assert_eq!(reales.google_token, "https://oauth2.googleapis.com/token");
    assert_eq!(reales.google_api, "https://www.googleapis.com/calendar/v3/");
    assert_eq!(reales.todoist, "https://api.todoist.com/api/v1/");
    assert!(!reales.google_de_prueba);
    let a = |g: &str, t: &str| ["sfmap.exe", "--google-base", g, "--todoist-base", t].map(String::from);
    let local = Bases::desde_args(&a("http://[::1]:9/", "http://localhost:8"));
    assert_eq!(local.google_token, "http://[::1]:9/token");
    assert_eq!(local.google_api, "http://[::1]:9/calendar/v3/");
    assert_eq!(local.todoist, "http://localhost:8/");
    assert!(local.google_de_prueba);
    for ajena in ["https://evil.test/", "http://127.0.0.1.evil.test", "http://user@127.0.0.1", "ftp://127.0.0.1", "127.0.0.1"] {
        assert_eq!(Bases::desde_args(&a(ajena, ajena)), reales, "{ajena}");
    }
    assert_eq!(Bases::desde_args(&["sfmap.exe".to_string(), "--google-base".to_string()]), reales);
}

fn todoist_falso() -> Servidor {
    Servidor::nuevo(|p| {
        let r = p.ruta.as_str();
        if r.starts_with("/projects") {
            return (200, r#"{"results":[{"id":"p1","name":"Frente uno"},{"id":"p9"}]}"#.into());
        }
        if r.starts_with("/sections") {
            return (200, r#"{"results":[{"id":"s1","name":"En curso"},{"id":"s2"}]}"#.into());
        }
        if r.starts_with("/tasks/completed/by_completion_date") {
            if r.contains("cursor=H2") {
                return (200, r#"{"items":[{"content":"Hecha dos","id":"h2"}],"next_cursor":null}"#.into());
            }
            return (200, r#"{"items":[{"content":"Hecha uno","task_id":"h1","project_id":"p1"}],"next_cursor":"H2"}"#.into());
        }
        if r.starts_with("/tasks/") && r.ends_with("/close") {
            return if r.contains("/t-malo/") { (500, "{}".into()) } else { (204, String::new()) };
        }
        if r.starts_with("/tasks?") {
            if r.contains("cursor=C2") {
                return (200, r#"{"results":[{"id":"t2","content":"Dos","priority":4,"due":{"datetime":"2026-12-05T09:30:00"}}],"next_cursor":null}"#.into());
            }
            return (
                200,
                r#"{"results":[{"id":"t1","content":"Uno","priority":1,"project_id":"p1","labels":["x"],"section_id":"s1","due":{"date":"2026-12-05"}}],"next_cursor":"C2"}"#.into(),
            );
        }
        (404, "{}".into())
    })
}

#[test]
fn las_tareas_se_leen_con_el_token_propio_de_sfmap_y_jamas_el_de_sfcal() {
    let g = google_falso();
    let t = todoist_falso();
    let b = bases(&g, &t);
    let mut e = escena(true, "sfmap");
    e.con_sfcal_intocable();
    e.llave("personal", "");
    escribir(&e.entorno.env_propio().unwrap(), &format!("TODOIST_API_TOKEN={TODOIST_PROPIO}\r\n"));
    let antes = huella(&e.raiz);
    let l = esperar(todoist::tareas(&e.todoist_cx(&b)));
    assert_eq!(l.fallo, None);
    let v = serde_json::to_value(&l).unwrap();
    assert_eq!(v["valor"].as_array().unwrap().len(), 2);
    assert_eq!(v["valor"][0]["section_id"], "s1");
    assert_eq!(v["valor"][1]["due"]["datetime"], "2026-12-05T09:30:00");
    assert_eq!(v["proyectos"]["p1"], "Frente uno");
    assert_eq!(v["secciones"]["s1"], "En curso");
    assert!(v["secciones"].get("s2").is_none());
    assert_eq!(v["proyectos"]["p9"], "");
    let pedidos = t.pedidos();
    assert!(pedidos.iter().all(|p| p.metodo == "GET" && p.autorizacion.as_deref() == Some(&format!("Bearer {TODOIST_PROPIO}"))));
    assert_eq!(pedidos.len(), 4);
    assert!(pedidos[0].ruta == "/projects?limit=200" && pedidos[1].ruta == "/sections?limit=200" && pedidos[2].ruta == "/tasks?limit=200");
    assert_eq!(huella(&e.raiz), antes);
    e.entorno.todoist_token = Some("DEL-ENTORNO".into());
    esperar(todoist::tareas(&e.todoist_cx(&b)));
    assert_eq!(t.pedidos().last().unwrap().autorizacion.as_deref(), Some("Bearer DEL-ENTORNO"));
}

#[test]
fn sin_token_de_todoist_no_se_pide_nada() {
    let g = google_falso();
    let t = todoist_falso();
    let b = bases(&g, &t);
    let e = escena(true, "sfmap");
    e.con_sfcal_intocable();
    let l = esperar(todoist::tareas(&e.todoist_cx(&b)));
    assert!(l.valor.is_none());
    assert_eq!(l.fallo.as_deref(), Some("sin TODOIST_API_TOKEN"));
    assert_eq!(esperar(todoist::cerrar(&e.todoist_cx(&b), "t1")).as_deref(), Some("sin TODOIST_API_TOKEN"));
    assert_eq!(esperar(todoist::completadas(&e.todoist_cx(&b), "a", "b")).fallo.as_deref(), Some("sin token"));
    assert!(t.pedidos().is_empty());
}

#[test]
fn los_fallos_http_de_todoist_dicen_que_hacer_y_no_traen_el_token() {
    let g = google_falso();
    for (codigo, trozo) in [
        (401, "HTTP 401: Todoist rechazó el token; revisa TODOIST_API_TOKEN (variable de entorno o %APPDATA%\\sfmap\\env)"),
        (429, "HTTP 429: Todoist pide esperar"),
        (503, "HTTP 503: Todoist no responde por ahora"),
        (418, "HTTP 418"),
    ] {
        let t = Servidor::nuevo(move |_| (codigo, format!("{{\"echo\":\"{TODOIST_PROPIO}\"}}")));
        let b = bases(&g, &t);
        let mut e = escena(true, "sfmap");
        e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
        let l = esperar(todoist::tareas(&e.todoist_cx(&b)));
        let f = l.fallo.unwrap();
        assert!(l.valor.is_none() && f.starts_with(trozo), "{codigo}: {f}");
        assert!(codigo != 418 || f == "HTTP 418");
        sin_secretos(&[f]);
    }
}

#[test]
fn si_los_proyectos_fallan_las_tareas_salen_sin_frente() {
    let t = Servidor::nuevo(|p| {
        if p.ruta.starts_with("/tasks?") {
            (200, r#"{"results":[{"id":"t1","content":"Uno","project_id":"p1"}]}"#.into())
        } else {
            (500, "{}".into())
        }
    });
    let g = google_falso();
    let b = bases(&g, &t);
    let mut e = escena(true, "sfmap");
    e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
    let l = esperar(todoist::tareas(&e.todoist_cx(&b)));
    assert_eq!(l.fallo, None);
    assert_eq!(l.valor.unwrap().len(), 1);
    assert!(l.proyectos.is_empty() && l.secciones.is_empty());
}

#[test]
fn una_pagina_de_tareas_que_no_se_entiende_es_un_fallo_y_no_una_lista_vacia() {
    let t = Servidor::nuevo(|p| if p.ruta.starts_with("/tasks?") { (200, r#"{"results":[{"id":"t1"}]}"#.into()) } else { (200, "{}".into()) });
    let g = google_falso();
    let b = bases(&g, &t);
    let mut e = escena(true, "sfmap");
    e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
    let l = esperar(todoist::tareas(&e.todoist_cx(&b)));
    assert!(l.valor.is_none());
    assert!(l.fallo.unwrap().contains("formato esperado"));
}

#[test]
fn las_hechas_de_hoy_siguen_el_cursor() {
    let g = google_falso();
    let t = todoist_falso();
    let b = bases(&g, &t);
    let mut e = escena(true, "sfmap");
    e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
    let l = esperar(todoist::completadas(&e.todoist_cx(&b), "2026-12-05T05:00:00Z", "2026-12-06T05:00:00Z"));
    assert_eq!(l.fallo, None);
    assert_eq!(l.valor.unwrap().len(), 2);
    let pedidos = t.pedidos();
    assert!(pedidos[0].ruta.contains("since=2026-12-05T05:00:00Z&until=2026-12-06T05:00:00Z&limit=200"));
    assert!(pedidos[1].ruta.ends_with("&cursor=H2"));
}

#[test]
fn cerrar_una_tarea_es_el_unico_post_y_solo_con_un_id_valido() {
    let g = google_falso();
    let t = todoist_falso();
    let b = bases(&g, &t);
    let mut e = escena(true, "sfmap");
    e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
    assert_eq!(esperar(todoist::cerrar(&e.todoist_cx(&b), "t1")), None);
    let f = esperar(todoist::cerrar(&e.todoist_cx(&b), "t-malo")).unwrap();
    assert!(f.starts_with("HTTP 500: Todoist no responde por ahora"), "{f}");
    for malo in ["", "../x", "a/b", "a?b", "a b"] {
        assert_eq!(esperar(todoist::cerrar(&e.todoist_cx(&b), malo)).as_deref(), Some("id de tarea no válido"));
    }
    let pedidos = t.pedidos();
    assert_eq!(pedidos.len(), 2);
    assert!(pedidos.iter().all(|p| p.metodo == "POST" && p.autorizacion.as_deref() == Some(&format!("Bearer {TODOIST_PROPIO}"))));
    assert_eq!(pedidos[0].ruta, "/tasks/t1/close");
}

#[test]
fn los_archivos_de_sfcal_se_leen_sin_tocarlos() {
    let e = escena(true, "sfmap");
    let rotulo = e.entorno.rotulo_archivo_sfcal("habitos.json");
    assert_eq!(rotulo, "%APPDATA%\\sfcal\\habitos.json");
    let a = sfcal::archivo(e.entorno.dir_sfcal().as_deref(), "habitos.json", rotulo.clone());
    assert_eq!((a.estado, a.texto, a.mtime_ms), ("ausente", None, None));
    assert_eq!(a.ruta, rotulo);
    e.llave("a", "");
    e.con_sfcal_intocable();
    escribir(&e.sfcal.join("habitos.json"), r#"{"marcas":{}}"#);
    let antes = huella(&e.raiz);
    let a = sfcal::archivo(Some(&e.sfcal), "habitos.json", rotulo.clone());
    assert_eq!((a.estado, a.texto.as_deref()), ("ok", Some(r#"{"marcas":{}}"#)));
    assert!(a.mtime_ms.unwrap() > 1.0e12);
    std::fs::write(e.sfcal.join("filtro-tareas.json"), [0xff, 0xfe, 0x00]).unwrap();
    let b = sfcal::archivo(Some(&e.sfcal), "filtro-tareas.json", "x".into());
    assert_eq!((b.estado, b.texto), ("ilegible", None));
    std::fs::remove_file(e.sfcal.join("filtro-tareas.json")).unwrap();
    assert_eq!(huella(&e.raiz), antes);
    assert_eq!(sfcal::archivo(None, "habitos.json", "x".into()).estado, "ausente");
}

#[test]
fn en_mac_la_carpeta_es_la_de_punto_y_el_flujo_completo_deja_intacta_la_de_sfcal() {
    let g = google_falso();
    let t = todoist_falso();
    let b = bases(&g, &t);
    let mut e = escena(false, "mapa-z");
    e.llave("personal", "");
    e.con_sfcal_intocable();
    e.entorno.todoist_token = Some(TODOIST_PROPIO.into());
    assert!(e.sfcal.ends_with(".calendario-z"));
    let antes = huella(&e.sfcal);
    assert!(e.google(&b).valor.is_some());
    assert!(esperar(todoist::tareas(&e.todoist_cx(&b))).valor.is_some());
    assert_eq!(esperar(todoist::cerrar(&e.todoist_cx(&b), "t1")), None);
    assert_eq!(huella(&e.sfcal), antes);
    let rotulo = e.google(&Bases::desde_args(&["x".into(), "--google-base".into(), "http://127.0.0.1:1".into()])).fallo.unwrap();
    assert!(rotulo.contains("sin conexión"), "{rotulo}");
    let vacia = escena(false, "mapa-z");
    assert_eq!(vacia.google(&b).fallo.as_deref(), Some("sin token de Calendario Z en ~/.calendario-z"));
}
