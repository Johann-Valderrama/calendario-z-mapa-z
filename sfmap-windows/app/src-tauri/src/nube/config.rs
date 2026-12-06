use serde::Serialize;
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::PathBuf;

const URL: &str = "MC_SUPABASE_URL";
const LLAVE: &str = "MC_SUPABASE_KEY";
const DUENO: &str = "MC_USER_ID";

#[derive(Clone, Default)]
pub struct Entorno {
    pub windows: bool,
    pub appdata: Option<OsString>,
    pub home: Option<OsString>,
    pub carpeta: String,
}

impl Entorno {
    pub fn real() -> Self {
        Self {
            windows: cfg!(windows),
            appdata: std::env::var_os("APPDATA"),
            home: std::env::var_os("HOME"),
            carpeta: crate::marca::carpeta(),
        }
    }

    pub fn ruta_env(&self) -> Option<PathBuf> {
        let (base, nombre) = if self.windows { (&self.appdata, self.carpeta.clone()) } else { (&self.home, format!(".{}", self.carpeta)) };
        base.as_ref().filter(|b| !b.is_empty()).map(|b| PathBuf::from(b).join(nombre).join("env"))
    }

    pub fn rotulo_env(&self) -> String {
        if self.windows { format!("%APPDATA%\\{}\\env", self.carpeta) } else { format!("~/.{}/env", self.carpeta) }
    }
}

#[derive(Clone)]
pub struct Config {
    pub url: String,
    pub llave: String,
    pub dueno: String,
}

impl std::fmt::Debug for Config {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Config").field("url", &self.url).field("llave", &"***").field("dueno", &self.dueno).finish()
    }
}

#[derive(Debug, Clone)]
pub enum Modo {
    Local,
    Nube(Config),
    Incompleta(String),
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "tipo", rename_all = "snake_case")]
pub enum ModoPublico {
    Local,
    Nube { anfitrion: String },
    Incompleta { problema: String },
}

impl Modo {
    pub fn publico(&self) -> ModoPublico {
        match self {
            Modo::Local => ModoPublico::Local,
            Modo::Nube(c) => ModoPublico::Nube { anfitrion: reqwest::Url::parse(&c.url).ok().and_then(|u| u.host_str().map(String::from)).unwrap_or_default() },
            Modo::Incompleta(p) => ModoPublico::Incompleta { problema: p.clone() },
        }
    }
}

pub fn leer_env(entorno: &Entorno) -> Option<HashMap<String, String>> {
    let texto = std::fs::read_to_string(entorno.ruta_env()?).ok()?;
    Some(parsear(&texto))
}

pub fn parsear(texto: &str) -> HashMap<String, String> {
    let mut m = HashMap::new();
    for linea in texto.trim_start_matches('\u{feff}').split('\n') {
        let s = linea.trim_matches(|c: char| c == ' ' || c == '\t' || c == '\r');
        if s.starts_with('#') {
            continue;
        }
        let Some((k, v)) = s.split_once('=') else { continue };
        m.insert(k.to_string(), v.trim_matches(|c| c == '"' || c == '\'' || c == ' ').to_string());
    }
    m
}

pub fn resolver(args: &[String], entorno: &Entorno) -> Modo {
    if args.iter().any(|a| a == "--local-dir" || a == "--local") {
        return Modo::Local;
    }
    let Some(valores) = leer_env(entorno) else { return Modo::Local };
    if [URL, LLAVE, DUENO].iter().any(|k| valores.contains_key(*k)) {
        return match configuracion_remota(&valores, entorno) {
            Ok(c) => Modo::Nube(c),
            Err(p) => Modo::Incompleta(p),
        };
    }
    Modo::Local
}

fn configuracion_remota(v: &HashMap<String, String>, entorno: &Entorno) -> Result<Config, String> {
    let incompleta = || format!("Completa {URL}, {LLAVE} y {DUENO} (UUID) en {}, o usa --local.", entorno.rotulo_env());
    let url = v.get(URL).and_then(|u| reqwest::Url::parse(u).ok().filter(|p| matches!(p.scheme(), "http" | "https") && p.host_str().is_some()).map(|_| u.clone()));
    let llave = v.get(LLAVE).filter(|k| !k.is_empty());
    let dueno = v.get(DUENO).filter(|d| d.len() == 36).and_then(|d| uuid::Uuid::parse_str(d).ok());
    match (url, llave, dueno) {
        (Some(u), Some(k), Some(d)) => Ok(Config {
            url: u.strip_suffix('/').map(String::from).unwrap_or(u),
            llave: k.clone(),
            dueno: d.to_string(),
        }),
        _ => Err(incompleta()),
    }
}
