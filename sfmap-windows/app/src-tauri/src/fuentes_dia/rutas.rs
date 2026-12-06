use std::ffi::OsString;
use std::path::PathBuf;

const VARIABLE_TOKEN: &str = "TODOIST_API_TOKEN";

#[derive(Clone, Default)]
pub struct Entorno {
    pub windows: bool,
    pub appdata: Option<OsString>,
    pub home: Option<OsString>,
    pub todoist_token: Option<String>,
    pub carpeta: String,
}

impl Entorno {
    pub fn real() -> Self {
        Self {
            windows: cfg!(windows),
            appdata: std::env::var_os("APPDATA"),
            home: std::env::var_os("HOME"),
            todoist_token: std::env::var(VARIABLE_TOKEN).ok(),
            carpeta: crate::marca::carpeta(),
        }
    }

    fn base(&self) -> Option<PathBuf> {
        let v = if self.windows { &self.appdata } else { &self.home };
        v.as_ref().filter(|b| !b.is_empty()).map(PathBuf::from)
    }

    fn en_base(&self, nombre: &str) -> Option<PathBuf> {
        let n = if self.windows { nombre.to_string() } else { format!(".{nombre}") };
        self.base().map(|b| b.join(n))
    }

    pub fn dir_sfcal(&self) -> Option<PathBuf> {
        self.en_base(pareja(&self.carpeta))
    }

    pub fn env_propio(&self) -> Option<PathBuf> {
        self.en_base(&self.carpeta).map(|d| d.join("env"))
    }

    pub fn rotulo_sfcal(&self) -> String {
        rotulo(self.windows, pareja(&self.carpeta), None)
    }

    pub fn rotulo_archivo_sfcal(&self, archivo: &str) -> String {
        rotulo(self.windows, pareja(&self.carpeta), Some(archivo))
    }

    pub fn rotulo_env_propio(&self) -> String {
        rotulo(self.windows, &self.carpeta, Some("env"))
    }
}

fn rotulo(windows: bool, carpeta: &str, archivo: Option<&str>) -> String {
    let (raiz, sep, punto) = if windows { ("%APPDATA%", '\\', "") } else { ("~", '/', ".") };
    let dir = format!("{raiz}{sep}{punto}{carpeta}");
    match archivo {
        Some(a) => format!("{dir}{sep}{a}"),
        None => dir,
    }
}

fn pareja(carpeta: &str) -> &str {
    if carpeta == "mapa-z" { "calendario-z" } else { "sfcal" }
}

pub fn token_todoist(entorno: &Entorno) -> Option<String> {
    if let Some(t) = entorno.todoist_token.as_ref().filter(|t| !t.is_empty()) {
        return Some(t.clone());
    }
    let texto = std::fs::read_to_string(entorno.env_propio()?).ok()?;
    let prefijo = format!("{VARIABLE_TOKEN}=");
    for linea in texto.split('\n') {
        let linea = linea.strip_suffix('\r').unwrap_or(linea);
        if let Some(v) = linea.strip_prefix(&prefijo) {
            let v = v.trim_matches(|c| c == '"' || c == '\'' || c == ' ');
            return if v.is_empty() { None } else { Some(v.to_string()) };
        }
    }
    None
}
