use super::peticion::{ocultar, prefijo};
use super::ErrorGoogle;
use crate::almacen::cuentas::{self, ArchivoToken};
use crate::oauth::config::Endpoints;
use serde::Deserialize;
use std::collections::HashMap;
use std::path::Path;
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
    fn de(&self, cuenta: &str) -> Arc<MutexAsync<Acceso>> {
        let mut m = self.0.lock().unwrap_or_else(|e| e.into_inner());
        m.entry(cuenta.to_string()).or_default().clone()
    }
}

pub fn uri_de_refresco(ep: &Endpoints, de_prueba: bool, archivo: &ArchivoToken) -> String {
    if de_prueba {
        ep.token.clone()
    } else {
        archivo.token_uri.clone().unwrap_or_else(|| ep.token.clone())
    }
}

pub async fn token(
    http: &reqwest::Client,
    dir: &Path,
    ep: &Endpoints,
    de_prueba: bool,
    sesiones: &Sesiones,
    cuenta: &str,
) -> Result<String, ErrorGoogle> {
    let candado = sesiones.de(cuenta);
    let mut a = candado.lock().await;
    if let (Some(t), Some(v)) = (&a.token, a.vence) {
        if v > Instant::now() + Duration::from_secs(60) {
            return Ok(t.clone());
        }
    }
    let archivo = cuentas::descubrir(dir)
        .into_iter()
        .find(|c| c.cuenta.id == cuenta)
        .ok_or_else(|| ErrorGoogle::new("sin-token", cuenta))?
        .token;
    let secretos = [archivo.client_secret.as_str(), archivo.refresh_token.as_str()];
    let cuerpo = [
        format!("client_id={}", archivo.client_id),
        format!("client_secret={}", archivo.client_secret),
        format!("refresh_token={}", archivo.refresh_token),
        "grant_type=refresh_token".to_string(),
    ]
    .join("&");
    let resp = http
        .post(uri_de_refresco(ep, de_prueba, &archivo))
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(cuerpo)
        .send()
        .await
        .map_err(|e| ErrorGoogle::new("red", ocultar(&super::texto_red(&e), &secretos)))?;
    let codigo = resp.status().as_u16();
    let texto = resp.text().await.unwrap_or_default();
    if codigo != 200 {
        let m = format!("refresh {cuenta} fallo (HTTP {codigo}): {}", prefijo(&ocultar(&texto, &secretos), 160));
        return Err(ErrorGoogle::new("auth", m));
    }
    #[derive(Deserialize)]
    struct R {
        access_token: String,
        expires_in: f64,
    }
    let r: R = serde_json::from_str(&texto)
        .map_err(|_| ErrorGoogle::new("respuesta", format!("refresh {cuenta}: la respuesta de token no trae access_token y expires_in")))?;
    let segundos = if r.expires_in.is_finite() { r.expires_in.clamp(0.0, 1e9) } else { 0.0 };
    a.token = Some(r.access_token.clone());
    a.vence = Some(Instant::now() + Duration::from_secs_f64(segundos));
    Ok(r.access_token)
}
