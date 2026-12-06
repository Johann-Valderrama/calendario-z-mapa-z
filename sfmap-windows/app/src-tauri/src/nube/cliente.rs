use super::error::{Codigo, ErrorNube, Resultado};
use std::error::Error as _;
use std::time::Duration;

const ESPERA_POR_DEFECTO_S: u64 = 30;

#[derive(Clone, Copy, PartialEq)]
pub enum Metodo {
    Get,
    Post,
    Patch,
    Delete,
}

pub fn http() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("no se pudo crear el cliente HTTP")
}

#[derive(Clone)]
pub struct Cliente {
    http: reqwest::Client,
    url: String,
    llave: String,
}

impl Cliente {
    pub fn nuevo(http: reqwest::Client, url: String, llave: String) -> Self {
        Self { http, url, llave }
    }

    fn sin_llave(&self, texto: String) -> String {
        if self.llave.is_empty() { texto } else { texto.replace(&self.llave, "***") }
    }

    pub async fn pedir(&self, metodo: Metodo, ruta: &str, cuerpo: Option<String>) -> Resultado<String> {
        let url = format!("{}{ruta}", self.url);
        let base = match metodo {
            Metodo::Get => self.http.get(&url),
            Metodo::Post => self.http.post(&url),
            Metodo::Patch => self.http.patch(&url),
            Metodo::Delete => self.http.delete(&url),
        };
        let mut pedido = base
            .header("apikey", &self.llave)
            .header("Authorization", format!("Bearer {}", self.llave))
            .header("Content-Type", "application/json");
        if matches!(metodo, Metodo::Post | Metodo::Patch) {
            pedido = pedido.header("Prefer", "return=representation");
        }
        if let Some(c) = cuerpo {
            pedido = pedido.body(c);
        }
        let resp = pedido.send().await.map_err(|e| self.error_red(e))?;
        let codigo = resp.status().as_u16();
        let espera = resp.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.trim().parse::<u64>().ok()).unwrap_or(ESPERA_POR_DEFECTO_S);
        let texto = resp.text().await.map_err(|e| self.error_red(e))?;
        if (200..300).contains(&codigo) {
            return Ok(texto);
        }
        let detalle = self.sin_llave(if texto.trim().is_empty() { format!("HTTP {codigo}") } else { texto });
        Err(match codigo {
            429 => ErrorNube::nuevo(Codigo::Limite, format!("HTTP 429: la nube limitó las peticiones; reintentar en {espera} s. {detalle}")),
            400..=499 => ErrorNube::nuevo(Codigo::Rechazo, format!("HTTP {codigo}: {detalle}")),
            _ => ErrorNube::nuevo(Codigo::Io, detalle),
        })
    }

    fn error_red(&self, e: reqwest::Error) -> ErrorNube {
        let e = e.without_url();
        let mut t = e.to_string();
        let mut causa = e.source();
        while let Some(c) = causa {
            t.push_str(": ");
            t.push_str(&c.to_string());
            causa = c.source();
        }
        ErrorNube::nuevo(Codigo::Io, self.sin_llave(format!("sin conexión con la nube ({t}); revisa la red y la dirección de MC_SUPABASE_URL")))
    }
}
