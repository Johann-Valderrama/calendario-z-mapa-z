use std::error::Error as _;
use std::time::Duration;

const GOOGLE_TOKEN: &str = "https://oauth2.googleapis.com/token";
const GOOGLE_API: &str = "https://www.googleapis.com/calendar/v3/";
const TODOIST_API: &str = "https://api.todoist.com/api/v1/";
const ARG_GOOGLE: &str = "--google-base";
const ARG_TODOIST: &str = "--todoist-base";

#[derive(Clone, Debug, PartialEq)]
pub struct Bases {
    pub google_token: String,
    pub google_api: String,
    pub todoist: String,
    pub google_de_prueba: bool,
}

impl Bases {
    #[cfg(test)]
    pub fn reales() -> Self {
        Self::desde_args(&[])
    }

    pub fn desde_args(args: &[String]) -> Self {
        let google = valor(args, ARG_GOOGLE).filter(|u| base_local(u)).map(|u| con_barra(u));
        let todoist = valor(args, ARG_TODOIST).filter(|u| base_local(u)).map(|u| con_barra(u));
        Self {
            google_token: google.as_ref().map(|b| format!("{b}token")).unwrap_or_else(|| GOOGLE_TOKEN.into()),
            google_api: google.as_ref().map(|b| format!("{b}calendar/v3/")).unwrap_or_else(|| GOOGLE_API.into()),
            todoist: todoist.unwrap_or_else(|| TODOIST_API.into()),
            google_de_prueba: google.is_some(),
        }
    }
}

fn valor<'a>(args: &'a [String], nombre: &str) -> Option<&'a String> {
    args.iter().position(|a| a == nombre).and_then(|i| args.get(i + 1))
}

fn con_barra(u: &str) -> String {
    if u.ends_with('/') { u.to_string() } else { format!("{u}/") }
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

#[derive(Debug, PartialEq)]
pub enum ErrorHttp {
    Codigo(u16),
    Red(String),
}

pub fn cliente() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("no se pudo crear el cliente HTTP")
}

fn texto_red(e: reqwest::Error) -> String {
    let e = e.without_url();
    let mut t = e.to_string();
    let mut causa = e.source();
    while let Some(c) = causa {
        t.push_str(": ");
        t.push_str(&c.to_string());
        causa = c.source();
    }
    format!("sin conexión ({t}); revisa la red y vuelve a intentar")
}

async fn responder(r: Result<reqwest::Response, reqwest::Error>) -> Result<(u16, String), ErrorHttp> {
    let resp = r.map_err(|e| ErrorHttp::Red(texto_red(e)))?;
    let codigo = resp.status().as_u16();
    let cuerpo = resp.text().await.map_err(|e| ErrorHttp::Red(texto_red(e)))?;
    Ok((codigo, cuerpo))
}

pub async fn get(c: &reqwest::Client, url: &str, token: &str) -> Result<String, ErrorHttp> {
    let (codigo, cuerpo) = responder(c.get(url).header("Authorization", format!("Bearer {token}")).send().await).await?;
    if (200..300).contains(&codigo) { Ok(cuerpo) } else { Err(ErrorHttp::Codigo(codigo)) }
}

pub async fn post_formulario(c: &reqwest::Client, url: &str, cuerpo: String) -> Result<(u16, String), ErrorHttp> {
    responder(c.post(url).header("Content-Type", "application/x-www-form-urlencoded").body(cuerpo).send().await).await
}

pub async fn post_vacio(c: &reqwest::Client, url: &str, token: &str) -> Result<u16, ErrorHttp> {
    let (codigo, _) = responder(c.post(url).header("Authorization", format!("Bearer {token}")).send().await).await?;
    Ok(codigo)
}

pub fn codificar(s: &str, extra: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || extra.as_bytes().contains(&b) {
            o.push(b as char);
        } else {
            o.push_str(&format!("%{b:02X}"));
        }
    }
    o
}
