mod cache;
#[cfg(windows)]
mod nativo;
mod protocolo;
mod rutas;
#[cfg(test)]
mod tests;

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::plugin::TauriPlugin;
use tauri::{Builder, Manager, Runtime, State};

const EXT_DOC: &[&str] = &["md", "html", "htm"];
const EXT_HTML: &[&str] = &["html", "htm"];

struct Estado {
    raiz: Option<PathBuf>,
    cache: Option<PathBuf>,
    tokens: protocolo::Tokens,
    actual: Mutex<Option<String>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Resuelto {
    archivo: String,
    relativa: String,
    fragmento: Option<String>,
    url: Option<String>,
    sha256: Option<String>,
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    b.plugin(plugin())
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("documentos")
        .setup(|app, _api| {
            let carpeta = crate::marca::carpeta();
            let home = std::env::var_os("HOME");
            app.manage(Estado {
                raiz: rutas::raiz(std::env::var_os("SFMAP_REPO"), std::env::var_os("APPDATA"), home.clone(), &carpeta),
                cache: cache::carpeta(std::env::var_os("LOCALAPPDATA"), home, &carpeta, &app.config().identifier),
                tokens: protocolo::Tokens::default(),
                actual: Mutex::new(None),
            });
            Ok(())
        })
        .on_webview_ready(|_webview| {
            #[cfg(windows)]
            nativo::vigilar_marcos(&_webview);
        })
        .register_uri_scheme_protocol(protocolo::ESQUEMA, |ctx, req| {
            let estado = ctx.app_handle().state::<Estado>();
            let r = protocolo::servir(&estado.tokens, req.uri().path());
            tauri::http::Response::builder()
                .status(r.estado)
                .header("Content-Type", r.tipo)
                .header("Content-Security-Policy", protocolo::politica())
                .header("Access-Control-Allow-Origin", "*")
                .header("X-Content-Type-Options", "nosniff")
                .header("Cache-Control", "no-store")
                .body(r.cuerpo)
                .unwrap()
        })
        .invoke_handler(tauri::generate_handler![raiz, resolver, leer_texto, abrir_html, cache_leer, cache_guardar, capturar_html])
        .build()
}

fn raiz_de(estado: &Estado) -> Result<&PathBuf, String> {
    estado.raiz.as_ref().ok_or_else(|| "No encuentro la carpeta de documentos (%APPDATA% o SFMAP_REPO)".to_string())
}

fn resolver_con(estado: &Estado, ruta: &str, ext: &[&str]) -> Result<rutas::Artefacto, String> {
    rutas::resolver(ruta, raiz_de(estado)?, ext).map_err(|e| e.mensaje)
}

#[tauri::command]
fn raiz(estado: State<'_, Estado>) -> Result<String, String> {
    raiz_de(&estado).map(|p| p.display().to_string())
}

#[tauri::command]
fn resolver(estado: State<'_, Estado>, ruta: String) -> Result<Resuelto, String> {
    let a = resolver_con(&estado, &ruta, EXT_DOC)?;
    Ok(Resuelto { archivo: a.archivo.display().to_string(), relativa: a.relativa, fragmento: a.fragmento, url: None, sha256: None })
}

#[tauri::command]
fn leer_texto(estado: State<'_, Estado>, ruta: String) -> Result<String, String> {
    let a = resolver_con(&estado, &ruta, EXT_DOC)?;
    std::fs::read_to_string(&a.archivo).map_err(|e| format!("No pude leer «{ruta}»: {e}"))
}

#[tauri::command]
fn abrir_html(estado: State<'_, Estado>, ruta: String) -> Result<Resuelto, String> {
    let a = resolver_con(&estado, &ruta, EXT_HTML)?;
    let token = estado.tokens.registrar(&a.carpeta, || uuid::Uuid::new_v4().simple().to_string());
    let nombre = a.archivo.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    let ancla = a.fragmento.as_deref().map(|f| format!("#{f}")).unwrap_or_default();
    let sin_ancla = format!("{}/{token}/{}", protocolo::origen(), protocolo::codificar_segmento(nombre));
    let sha256 = std::fs::read(&a.archivo).ok().map(|b| Sha256::digest(&b).iter().map(|x| format!("{x:02x}")).collect());
    *estado.actual.lock().unwrap() = Some(sin_ancla.clone());
    Ok(Resuelto {
        archivo: a.archivo.display().to_string(),
        relativa: a.relativa,
        fragmento: a.fragmento,
        url: Some(format!("{sin_ancla}{ancla}")),
        sha256,
    })
}

#[tauri::command]
async fn capturar_html<R: Runtime>(webview: tauri::Webview<R>, x: f64, y: f64, ancho: f64, alto: f64, escala: f64) -> Result<String, String> {
    let parametros = serde_json::json!({
        "format": "png",
        "clip": { "x": x, "y": y, "width": ancho, "height": alto, "scale": escala },
    })
    .to_string();
    #[cfg(windows)]
    return nativo::capturar(webview, parametros).await;
    #[cfg(not(windows))]
    {
        let _ = (webview, parametros);
        Err("La vista previa del HTML solo se captura en Windows".into())
    }
}

#[tauri::command]
fn cache_leer(estado: State<'_, Estado>, clave: String) -> Result<tauri::ipc::Response, String> {
    let Some(dir) = estado.cache.as_ref() else { return Ok(tauri::ipc::Response::new(Vec::new())) };
    Ok(tauri::ipc::Response::new(cache::leer(dir, &clave)?.unwrap_or_default()))
}

#[tauri::command]
fn cache_guardar(estado: State<'_, Estado>, clave: String, png: Vec<u8>) -> Result<(), String> {
    let dir = estado.cache.as_ref().ok_or("No encuentro la carpeta de cache (%LOCALAPPDATA%)")?;
    cache::guardar(dir, &clave, &png)
}
