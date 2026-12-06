use super::errores::{de_http, Servicio};
use super::http::{self, Bases};
use super::rutas::{token_todoist, Entorno};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

const PAGINAS: usize = 20;

#[derive(Deserialize, Serialize)]
pub struct Vence {
    date: Option<String>,
    datetime: Option<String>,
}

#[derive(Deserialize, Serialize)]
pub struct Tarea {
    id: String,
    content: String,
    priority: Option<i64>,
    project_id: Option<String>,
    due: Option<Vence>,
    labels: Option<Vec<String>>,
    section_id: Option<String>,
}

#[derive(Deserialize)]
struct PaginaTareas {
    results: Option<Vec<Tarea>>,
    next_cursor: Option<String>,
}

#[derive(Deserialize)]
struct Nombres {
    results: Option<Vec<Nombre>>,
}

#[derive(Deserialize)]
struct Nombre {
    id: String,
    name: Option<String>,
}

#[derive(Serialize)]
pub struct LecturaTareas {
    pub valor: Option<Vec<Tarea>>,
    pub proyectos: BTreeMap<String, String>,
    pub secciones: BTreeMap<String, String>,
    pub fallo: Option<String>,
}

#[derive(Serialize)]
pub struct LecturaCompletadas {
    pub valor: Option<Vec<Value>>,
    pub fallo: Option<String>,
}

pub struct Contexto<'a> {
    pub http: &'a reqwest::Client,
    pub entorno: &'a Entorno,
    pub bases: &'a Bases,
}

impl Contexto<'_> {
    fn error(&self, e: &http::ErrorHttp) -> String {
        de_http(Servicio::Todoist, e, &self.entorno.rotulo_env_propio())
    }

    async fn nombres(&self, ruta: &str, tk: &str, sin_nombre_vacio: bool) -> BTreeMap<String, String> {
        let url = format!("{}{ruta}?limit=200", self.bases.todoist);
        let Ok(cuerpo) = http::get(self.http, &url, tk).await else { return BTreeMap::new() };
        let Ok(n) = serde_json::from_str::<Nombres>(&cuerpo) else { return BTreeMap::new() };
        n.results
            .unwrap_or_default()
            .into_iter()
            .filter_map(|x| Some((x.id, if sin_nombre_vacio { x.name.unwrap_or_default() } else { x.name? })))
            .collect()
    }
}

fn sufijo_cursor(cursor: &Option<String>) -> String {
    cursor.as_ref().map(|c| format!("&cursor={}", http::codificar(c, ""))).unwrap_or_default()
}

pub async fn tareas(cx: &Contexto<'_>) -> LecturaTareas {
    let sin = |fallo: String| LecturaTareas { valor: None, proyectos: BTreeMap::new(), secciones: BTreeMap::new(), fallo: Some(fallo) };
    let Some(tk) = token_todoist(cx.entorno) else { return sin("sin TODOIST_API_TOKEN".into()) };
    let proyectos = cx.nombres("projects", &tk, true).await;
    let secciones = cx.nombres("sections", &tk, false).await;
    let mut crudas = vec![];
    let mut cursor: Option<String> = None;
    for _ in 0..PAGINAS {
        let url = format!("{}tasks?limit=200{}", cx.bases.todoist, sufijo_cursor(&cursor));
        let cuerpo = match http::get(cx.http, &url, &tk).await {
            Ok(c) => c,
            Err(e) => return sin(cx.error(&e)),
        };
        let Ok(pagina) = serde_json::from_str::<PaginaTareas>(&cuerpo) else {
            return sin("la respuesta de Todoist no tiene el formato esperado".into());
        };
        crudas.extend(pagina.results.unwrap_or_default());
        match pagina.next_cursor {
            Some(c) => cursor = Some(c),
            None => break,
        }
    }
    LecturaTareas { valor: Some(crudas), proyectos, secciones, fallo: None }
}

pub async fn completadas(cx: &Contexto<'_>, desde: &str, hasta: &str) -> LecturaCompletadas {
    let sin = |fallo: String| LecturaCompletadas { valor: None, fallo: Some(fallo) };
    let Some(tk) = token_todoist(cx.entorno) else { return sin("sin token".into()) };
    let mut items = vec![];
    let mut cursor: Option<String> = None;
    for _ in 0..PAGINAS {
        let url = format!(
            "{}tasks/completed/by_completion_date?since={}&until={}&limit=200{}",
            cx.bases.todoist,
            http::codificar(desde, "-._~:"),
            http::codificar(hasta, "-._~:"),
            sufijo_cursor(&cursor)
        );
        let cuerpo = match http::get(cx.http, &url, &tk).await {
            Ok(c) => c,
            Err(e) => return sin(cx.error(&e)),
        };
        let pagina: Option<Value> = serde_json::from_str(&cuerpo).ok();
        let Some(Value::Array(pag)) = pagina.as_ref().and_then(|p| p.get("items")).cloned().filter(|i| i.as_array().is_some_and(|a| a.iter().all(Value::is_object))) else {
            return sin("la respuesta de Todoist no tiene el formato esperado".into());
        };
        items.extend(pag);
        match pagina.as_ref().and_then(|p| p.get("next_cursor")).and_then(Value::as_str) {
            Some(c) => cursor = Some(c.to_string()),
            None => return LecturaCompletadas { valor: Some(items), fallo: None },
        }
    }
    sin("Todoist devolvió más páginas de hechas de las que Mapa Z lee".into())
}

pub async fn cerrar(cx: &Contexto<'_>, id: &str) -> Option<String> {
    let Some(tk) = token_todoist(cx.entorno) else { return Some("sin TODOIST_API_TOKEN".into()) };
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
        return Some("id de tarea no válido".into());
    }
    let url = format!("{}tasks/{id}/close", cx.bases.todoist);
    match http::post_vacio(cx.http, &url, &tk).await {
        Ok(c) if (200..300).contains(&c) => None,
        Ok(c) => Some(cx.error(&http::ErrorHttp::Codigo(c))),
        Err(e) => Some(cx.error(&e)),
    }
}
