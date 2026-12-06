use super::errores::{de_http, Servicio};
use super::http::{self, Bases, ErrorHttp};
use super::rutas::Entorno;
use super::sfcal::{self, Cuenta, Llave};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::async_runtime::Mutex as MutexAsync;

#[derive(Default)]
struct Acceso {
    token: Option<String>,
    vence: Option<Instant>,
}

#[derive(Default)]
pub struct Sesiones(Mutex<HashMap<String, Arc<MutexAsync<Acceso>>>>);

impl Sesiones {
    fn de(&self, etiqueta: &str) -> Arc<MutexAsync<Acceso>> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).entry(etiqueta.to_string()).or_default().clone()
    }
}

#[derive(Deserialize)]
struct ListaCal {
    items: Option<Vec<ItemCal>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ItemCal {
    id: String,
    summary: Option<String>,
    summary_override: Option<String>,
    background_color: Option<String>,
    foreground_color: Option<String>,
    access_role: Option<String>,
    primary: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pagina {
    items: Option<Vec<EventoGoogle>>,
    next_page_token: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EventoGoogle {
    id: String,
    etag: Option<String>,
    status: Option<String>,
    summary: Option<String>,
    description: Option<String>,
    location: Option<String>,
    start: Option<Marca>,
    end: Option<Marca>,
    recurring_event_id: Option<String>,
    updated: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Marca {
    date: Option<String>,
    date_time: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Calendario {
    id: String,
    cuenta: String,
    resumen: String,
    color_fondo: String,
    color_texto: String,
    rol: String,
    primario: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EventoDeCalendario {
    calendario_id: String,
    cuenta: String,
    evento: EventoGoogle,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lectura {
    pub valor: Option<Vec<EventoDeCalendario>>,
    pub calendarios: Vec<Calendario>,
    pub fallo: Option<String>,
}

pub struct Contexto<'a> {
    pub http: &'a reqwest::Client,
    pub entorno: &'a Entorno,
    pub bases: &'a Bases,
    pub sesiones: &'a Sesiones,
}

async fn token(cx: &Contexto<'_>, llave: &Llave) -> Result<String, String> {
    let candado = cx.sesiones.de(&llave.etiqueta);
    let mut a = candado.lock().await;
    if let (Some(t), Some(v)) = (&a.token, a.vence) {
        if v > Instant::now() + Duration::from_secs(60) {
            return Ok(t.clone());
        }
    }
    let destino = if cx.bases.google_de_prueba {
        cx.bases.google_token.clone()
    } else {
        llave.token_uri.clone().unwrap_or_else(|| cx.bases.google_token.clone())
    };
    let cuerpo = format!(
        "client_id={}&client_secret={}&refresh_token={}&grant_type=refresh_token",
        llave.client_id, llave.client_secret, llave.refresh_token
    );
    let (codigo, texto) = http::post_formulario(cx.http, &destino, cuerpo)
        .await
        .map_err(|e| de_http(Servicio::GoogleLlave, &e, ""))?;
    if codigo != 200 {
        return Err(de_http(Servicio::GoogleLlave, &ErrorHttp::Codigo(codigo), ""));
    }
    #[derive(Deserialize)]
    struct R {
        access_token: String,
        expires_in: f64,
    }
    let r: R = serde_json::from_str(&texto).map_err(|_| "la respuesta de Google no trae access_token y expires_in".to_string())?;
    let segundos = if r.expires_in.is_finite() { r.expires_in.clamp(0.0, 1e9) } else { 0.0 };
    a.token = Some(r.access_token.clone());
    a.vence = Some(Instant::now() + Duration::from_secs_f64(segundos));
    Ok(r.access_token)
}

async fn pedir<T: serde::de::DeserializeOwned>(cx: &Contexto<'_>, url: &str, tk: &str, que: &str) -> Result<T, String> {
    let cuerpo = http::get(cx.http, url, tk).await.map_err(|e| de_http(Servicio::Google, &e, ""))?;
    serde_json::from_str(&cuerpo).map_err(|_| format!("la respuesta de Google ({que}) no tiene el formato esperado"))
}

async fn eventos_de(cx: &Contexto<'_>, cal: &Calendario, desde: &str, hasta: &str, tk: &str) -> Result<Vec<EventoDeCalendario>, String> {
    let mut salida = vec![];
    let mut siguiente: Option<String> = None;
    for _ in 0..8 {
        let mut url = format!(
            "{}calendars/{}/events?timeMin={}&timeMax={}&singleEvents=true&orderBy=startTime&maxResults=250&showDeleted=false",
            cx.bases.google_api,
            http::codificar(&cal.id, ""),
            http::codificar(desde, "-._~:"),
            http::codificar(hasta, "-._~:"),
        );
        if let Some(t) = &siguiente {
            url.push_str(&format!("&pageToken={}", http::codificar(t, "-._~")));
        }
        let pagina: Pagina = pedir(cx, &url, tk, "eventos").await?;
        for evento in pagina.items.unwrap_or_default() {
            salida.push(EventoDeCalendario { calendario_id: cal.id.clone(), cuenta: cal.cuenta.clone(), evento });
        }
        match pagina.next_page_token {
            Some(t) => siguiente = Some(t),
            None => break,
        }
    }
    Ok(salida)
}

async fn de_una_cuenta(
    cx: &Contexto<'_>,
    llave: &Llave,
    escondidos: &std::collections::HashSet<String>,
    desde: &str,
    hasta: &str,
    calendarios: &mut Vec<Calendario>,
    todos: &mut Vec<EventoDeCalendario>,
) -> Result<(), String> {
    let tk = token(cx, llave).await?;
    let lista: ListaCal = pedir(cx, &format!("{}users/me/calendarList?maxResults=250", cx.bases.google_api), &tk, "calendarios").await?;
    for it in lista.items.unwrap_or_default() {
        if escondidos.contains(&it.id) {
            continue;
        }
        let cal = Calendario {
            resumen: it.summary_override.or(it.summary).unwrap_or_else(|| it.id.clone()),
            color_fondo: it.background_color.unwrap_or_else(|| "#8C27F1".into()),
            color_texto: it.foreground_color.unwrap_or_else(|| "#ffffff".into()),
            rol: it.access_role.unwrap_or_else(|| "reader".into()),
            primario: it.primary.unwrap_or(false),
            cuenta: llave.etiqueta.clone(),
            id: it.id,
        };
        let eventos = eventos_de(cx, &cal, desde, hasta, &tk).await;
        calendarios.push(cal);
        todos.extend(eventos?);
    }
    Ok(())
}

pub async fn leer(cx: &Contexto<'_>, desde: &str, hasta: &str) -> Lectura {
    let dir = cx.entorno.dir_sfcal();
    let cuentas = dir.as_deref().map(sfcal::cuentas).unwrap_or_default();
    if cuentas.is_empty() {
        return Lectura {
            valor: None,
            calendarios: vec![],
            fallo: Some(format!("sin token de Calendario Z en {}", cx.entorno.rotulo_sfcal())),
        };
    }
    let (escondidos, aviso_state) = dir.as_deref().map(sfcal::ocultos).unwrap_or_default();
    let mut todos = vec![];
    let mut calendarios = vec![];
    let mut fallos = vec![];
    for cuenta in &cuentas {
        match cuenta {
            Cuenta::Ilegible { etiqueta, motivo } => fallos.push(format!("{etiqueta}: {motivo}")),
            Cuenta::Lista(llave) => {
                if let Err(m) = de_una_cuenta(cx, llave, &escondidos, desde, hasta, &mut calendarios, &mut todos).await {
                    fallos.push(format!("{}: {m}", llave.etiqueta));
                }
            }
        }
    }
    let sin_error_de_cuenta = fallos.is_empty();
    fallos.extend(aviso_state);
    let fallo = if fallos.is_empty() { None } else { Some(fallos.join(" · ")) };
    if todos.is_empty() && !sin_error_de_cuenta {
        return Lectura { valor: None, calendarios, fallo };
    }
    Lectura { valor: Some(todos), calendarios, fallo }
}
