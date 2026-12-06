use super::cliente::{Cliente, Metodo};
use super::config::{leer_env, Entorno};
use serde::{Deserialize, Serialize};

const URL: &str = "SF_SUPABASE_URL";
const LLAVE: &str = "SF_SUPABASE_KEY";
const DIAS: u32 = 30;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FilaMrr {
    pub date: String,
    pub mrr_cents: Option<f64>,
    pub active_subs: Option<f64>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct LecturaMrr {
    pub filas: Option<Vec<FilaMrr>>,
    pub fallo: Option<String>,
}

fn fallo(m: impl Into<String>) -> LecturaMrr {
    LecturaMrr { filas: None, fallo: Some(m.into()) }
}

pub async fn leer(http: &reqwest::Client, entorno: &Entorno) -> LecturaMrr {
    let valores = leer_env(entorno).unwrap_or_default();
    let (Some(url), Some(llave)) = (valores.get(URL).filter(|v| !v.is_empty()), valores.get(LLAVE).filter(|v| !v.is_empty())) else {
        return fallo("sin credenciales de la nube");
    };
    let base = url.strip_suffix('/').unwrap_or(url).to_string();
    let cliente = Cliente::nuevo(http.clone(), base, llave.clone());
    let ruta = format!("/rest/v1/daily_business_metrics?select=date,mrr_cents,active_subs&order=date.desc&limit={DIAS}");
    match cliente.pedir(Metodo::Get, &ruta, None).await {
        Ok(cuerpo) => match serde_json::from_str::<Vec<FilaMrr>>(&cuerpo) {
            Ok(filas) => LecturaMrr { filas: Some(filas), fallo: None },
            Err(_) => fallo("la respuesta de la tabla del MRR no tiene el formato esperado"),
        },
        Err(e) => fallo(e.mensaje),
    }
}
