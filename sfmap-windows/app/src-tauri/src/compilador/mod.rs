use serde::Serialize;
use std::time::Duration;

pub const TOKEN: &str = "SFMAP_COMPILADOR_TOKEN";
pub const BASE: &str = "SFMAP_CANVAS_URL";
const BASE_POR_DEFECTO: &str = "http://localhost:3000";

#[derive(Debug, PartialEq, Serialize)]
pub struct Respuesta {
    pub status: u16,
    pub cuerpo: String,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Codigo {
    SinToken,
    NoResponde,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Fallo {
    pub codigo: Codigo,
    pub mensaje: String,
}

pub struct Puerta {
    http: reqwest::Client,
    base: String,
    token: Option<String>,
    rotulo: String,
}

impl Puerta {
    pub fn nueva(base: Option<String>, token: Option<String>, rotulo: String) -> Self {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(40))
            .read_timeout(Duration::from_secs(40))
            .build()
            .expect("no se pudo crear el cliente HTTP");
        let base = base.filter(|b| !b.is_empty()).unwrap_or_else(|| BASE_POR_DEFECTO.to_string());
        Self { http, base, token: token.filter(|t| !t.is_empty()), rotulo }
    }

    pub async fn recompilar(&self, id: &str, cuerpo: String) -> Result<Respuesta, Fallo> {
        let Some(token) = &self.token else {
            return Err(Fallo { codigo: Codigo::SinToken, mensaje: self.rotulo.clone() });
        };
        let resp = self
            .http
            .post(format!("{}/api/canvas/pages/{id}/region", self.base))
            .header("Authorization", format!("Bearer {token}"))
            .header("Content-Type", "application/json")
            .body(cuerpo)
            .send()
            .await
            .map_err(|_| self.no_responde())?;
        let status = resp.status().as_u16();
        let texto = resp.text().await.map_err(|_| self.no_responde())?;
        Ok(Respuesta { status, cuerpo: texto.replace(token.as_str(), "***") })
    }

    fn no_responde(&self) -> Fallo {
        Fallo { codigo: Codigo::NoResponde, mensaje: self.base.clone() }
    }
}

pub fn conectar<R: tauri::Runtime>(b: tauri::Builder<R>) -> tauri::Builder<R> {
    b.plugin(plugin())
}

fn plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("compilador")
        .setup(|app, _api| {
            use tauri::Manager;
            let entorno = crate::nube::config::Entorno::real();
            let token = crate::nube::config::leer_env(&entorno).and_then(|v| v.get(TOKEN).cloned());
            app.manage(Puerta::nueva(std::env::var(BASE).ok(), token, entorno.rotulo_env()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![recompilar])
        .build()
}

#[tauri::command]
async fn recompilar(puerta: tauri::State<'_, Puerta>, id: String, cuerpo: String) -> Result<Respuesta, Fallo> {
    puerta.recompilar(&id, cuerpo).await
}

#[cfg(test)]
mod tests;
