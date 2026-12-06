use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::path::Path;
use std::time::UNIX_EPOCH;

const TOPE_ARCHIVO: u64 = 16 * 1024 * 1024;

pub struct Llave {
    pub etiqueta: String,
    pub client_id: String,
    pub client_secret: String,
    pub refresh_token: String,
    pub token_uri: Option<String>,
}

pub enum Cuenta {
    Lista(Llave),
    Ilegible { etiqueta: String, motivo: String },
}

impl Cuenta {
    #[cfg(test)]
    pub fn etiqueta(&self) -> &str {
        match self {
            Cuenta::Lista(l) => &l.etiqueta,
            Cuenta::Ilegible { etiqueta, .. } => etiqueta,
        }
    }
}

pub fn cuentas(dir: &Path) -> Vec<Cuenta> {
    let Ok(lista) = std::fs::read_dir(dir) else { return vec![] };
    let mut etiquetas: Vec<String> = lista
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .filter(|n| n.len() >= 11 && n.starts_with("token-") && n.ends_with(".json"))
        .map(|n| n[6..n.len() - 5].to_string())
        .collect();
    etiquetas.sort();
    etiquetas.into_iter().map(|e| leer_llave(dir, e)).collect()
}

fn leer_llave(dir: &Path, etiqueta: String) -> Cuenta {
    let nombre = format!("token-{etiqueta}.json");
    let ilegible = |detalle: &str| Cuenta::Ilegible {
        motivo: format!("{nombre} ilegible ({detalle}); vuelve a conectar la cuenta en Calendario Z"),
        etiqueta: etiqueta.clone(),
    };
    let Ok(bytes) = std::fs::read(dir.join(&nombre)) else { return ilegible("no se pudo leer el archivo") };
    let Ok(Value::Object(o)) = serde_json::from_slice::<Value>(&bytes) else { return ilegible("no es un JSON válido") };
    let requerido = |campo: &str| match o.get(campo) {
        Some(Value::String(s)) => Ok(s.clone()),
        Some(_) => Err(format!("{campo} no es texto")),
        None => Err(format!("falta {campo}")),
    };
    let opcional = |campo: &str| match o.get(campo) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) => Ok(Some(s.clone())),
        Some(_) => Err(format!("{campo} no es texto")),
    };
    let leido = (|| {
        let l = Llave {
            client_id: requerido("client_id")?,
            client_secret: requerido("client_secret")?,
            refresh_token: requerido("refresh_token")?,
            token_uri: opcional("token_uri")?,
            etiqueta: etiqueta.clone(),
        };
        opcional("account")?;
        Ok::<Llave, String>(l)
    })();
    match leido {
        Ok(l) => Cuenta::Lista(l),
        Err(detalle) => ilegible(&detalle),
    }
}

pub fn ocultos(dir: &Path) -> (HashSet<String>, Option<String>) {
    let ruta = dir.join("cache").join("state.json");
    let bytes = match std::fs::read(&ruta) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return (HashSet::new(), None),
        Err(_) => return (HashSet::new(), Some(AVISO_STATE.to_string())),
    };
    match serde_json::from_slice::<Value>(&bytes) {
        Ok(Value::Object(o)) => match o.get("hiddenCalendarIds") {
            None | Some(Value::Null) => (HashSet::new(), None),
            Some(Value::Array(a)) if a.iter().all(Value::is_string) => {
                (a.iter().filter_map(|v| v.as_str().map(String::from)).collect(), None)
            }
            Some(_) => (HashSet::new(), Some(AVISO_STATE.to_string())),
        },
        _ => (HashSet::new(), Some(AVISO_STATE.to_string())),
    }
}

const AVISO_STATE: &str = "cache/state.json de Calendario Z ilegible: se muestran todos los calendarios, también los que ocultaste; abre Calendario Z para que lo reescriba";

#[derive(Serialize, Debug, PartialEq)]
pub struct ResumenCuentas {
    pub cuentas: Vec<String>,
    pub ocultos: usize,
}

pub fn resumen_cuentas(dir: Option<&Path>) -> ResumenCuentas {
    let Some(dir) = dir else { return ResumenCuentas { cuentas: vec![], ocultos: 0 } };
    let cuentas = cuentas(dir)
        .into_iter()
        .map(|c| match c {
            Cuenta::Lista(l) => l.etiqueta,
            Cuenta::Ilegible { etiqueta, .. } => etiqueta,
        })
        .collect();
    ResumenCuentas { cuentas, ocultos: ocultos(dir).0.len() }
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Archivo {
    pub ruta: String,
    pub estado: &'static str,
    pub texto: Option<String>,
    pub mtime_ms: Option<f64>,
}

pub fn archivo(dir: Option<&Path>, nombre: &str, rotulo: String) -> Archivo {
    let sin = |estado| Archivo { ruta: rotulo.clone(), estado, texto: None, mtime_ms: None };
    let Some(dir) = dir else { return sin("ausente") };
    let ruta = dir.join(nombre);
    let meta = match std::fs::metadata(&ruta) {
        Ok(m) => m,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return sin("ausente"),
        Err(_) => return sin("ilegible"),
    };
    if meta.len() > TOPE_ARCHIVO {
        return sin("ilegible");
    }
    let mtime_ms = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs_f64() * 1000.0);
    match std::fs::read_to_string(&ruta) {
        Ok(texto) => Archivo { ruta: rotulo, estado: "ok", texto: Some(texto), mtime_ms },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => sin("ausente"),
        Err(_) => sin("ilegible"),
    }
}
