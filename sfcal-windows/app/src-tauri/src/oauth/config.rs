use std::path::PathBuf;

const AUTH: &str = "https://accounts.google.com/o/oauth2/auth";
const TOKEN: &str = "https://oauth2.googleapis.com/token";
const API: &str = "https://www.googleapis.com/calendar/v3/";
const RED: &str = "https://accounts.google.com/";

const ARG_BASE: &str = "--google-base";
const ARG_DESCARGAS: &str = "--descargas";
const ARG_NAVEGADOR: &str = "--navegador-prueba";

#[derive(Clone, Debug, PartialEq)]
pub struct Endpoints {
    pub auth: String,
    pub token: String,
    pub api: String,
    pub red: String,
}

fn valor<'a>(args: &'a [String], nombre: &str) -> Option<&'a String> {
    args.iter().position(|a| a == nombre).and_then(|i| args.get(i + 1))
}

fn base_local(url: &str) -> bool {
    let Some(resto) = url.strip_prefix("http://").or_else(|| url.strip_prefix("https://")) else { return false };
    let autoridad = resto.split('/').next().unwrap_or("");
    if autoridad.is_empty() || autoridad.contains('@') || autoridad.contains('\\') || autoridad.contains('#') {
        return false;
    }
    let host = match autoridad.strip_prefix('[') {
        Some(v6) => match v6.split_once(']') {
            Some((h, puerto)) if puerto.is_empty() || puerto.starts_with(':') => format!("[{h}]"),
            _ => return false,
        },
        None => autoridad.split(':').next().unwrap_or("").to_string(),
    };
    matches!(host.as_str(), "127.0.0.1" | "localhost" | "[::1]")
}

pub fn endpoints(args: &[String]) -> Endpoints {
    match valor(args, ARG_BASE) {
        Some(b) if base_local(b) => {
            let b = if b.ends_with('/') { b.clone() } else { format!("{b}/") };
            Endpoints {
                auth: format!("{b}o/oauth2/auth"),
                token: format!("{b}token"),
                api: format!("{b}calendar/v3/"),
                red: b,
            }
        }
        _ => Endpoints { auth: AUTH.into(), token: TOKEN.into(), api: API.into(), red: RED.into() },
    }
}

pub fn descargas_de_prueba(args: &[String]) -> Option<PathBuf> {
    valor(args, ARG_DESCARGAS).map(PathBuf::from)
}

pub fn navegador_de_prueba(args: &[String]) -> Option<PathBuf> {
    valor(args, ARG_NAVEGADOR).map(PathBuf::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(extra: &[&str]) -> Vec<String> {
        std::iter::once("sfcal.exe").chain(extra.iter().copied()).map(String::from).collect()
    }

    #[test]
    fn por_defecto_los_de_google() {
        let e = endpoints(&a(&[]));
        assert_eq!(e.auth, "https://accounts.google.com/o/oauth2/auth");
        assert_eq!(e.token, "https://oauth2.googleapis.com/token");
        assert_eq!(e.api, "https://www.googleapis.com/calendar/v3/");
        assert_eq!(descargas_de_prueba(&a(&[])), None);
        assert_eq!(navegador_de_prueba(&a(&[])), None);
    }

    #[test]
    fn base_de_prueba_solo_local() {
        let e = endpoints(&a(&["--google-base", "http://127.0.0.1:4100"]));
        assert_eq!(e.auth, "http://127.0.0.1:4100/o/oauth2/auth");
        assert_eq!(e.token, "http://127.0.0.1:4100/token");
        assert_eq!(e.api, "http://127.0.0.1:4100/calendar/v3/");
        assert_eq!(endpoints(&a(&["--google-base", "http://[::1]:9/"])).token, "http://[::1]:9/token");
        for ajena in [
            "https://evil.test/",
            "http://127.0.0.1.evil.test/",
            "http://127.0.0.1@evil.test/",
            "http://evil.test#@127.0.0.1/",
            "http://localhost.evil.test/",
            "ftp://127.0.0.1/",
            "127.0.0.1:4000",
            "http://127.0.0.1\\@evil.test/",
        ] {
            assert_eq!(endpoints(&a(&["--google-base", ajena])).token, TOKEN, "{ajena}");
        }
        assert_eq!(endpoints(&a(&["--google-base"])).token, TOKEN);
    }

    #[test]
    fn rutas_de_prueba() {
        let args = a(&["--descargas", r"C:\t\d", "--navegador-prueba", r"C:\t\n.txt"]);
        assert_eq!(descargas_de_prueba(&args), Some(PathBuf::from(r"C:\t\d")));
        assert_eq!(navegador_de_prueba(&args), Some(PathBuf::from(r"C:\t\n.txt")));
    }
}
