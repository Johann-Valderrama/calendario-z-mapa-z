use base64::Engine;
use std::sync::{Arc, Mutex};
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use windows::core::HSTRING;

type Fin = Arc<Mutex<Option<Box<dyn FnOnce(Result<(), String>) + Send>>>>;

fn avisar(fin: &Fin, r: Result<(), String>) {
    if let Some(f) = fin.lock().ok().and_then(|mut g| g.take()) {
        f(r);
    }
}

pub fn capturar(ventana: &tauri::WebviewWindow, salida: String, ancho: u32, alto: u32, fin: impl FnOnce(Result<(), String>) + Send + 'static) {
    let fin: Fin = Arc::new(Mutex::new(Some(Box::new(fin))));
    let fin_wv = fin.clone();
    let r = ventana.with_webview(move |wv| unsafe {
        let core = match wv.controller().CoreWebView2() {
            Ok(c) => c,
            Err(e) => return avisar(&fin_wv, Err(e.to_string())),
        };
        let core2 = core.clone();
        let fin_a = fin_wv.clone();
        let tam = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |err, _| {
            if let Err(e) = err {
                avisar(&fin_a, Err(e.to_string()));
                return Ok(());
            }
            let (fin_b, salida) = (fin_a.clone(), salida.clone());
            let pagina = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |err, json| {
                avisar(&fin_b, err.map_err(|e| e.to_string()).and_then(|_| guardar_png(&json, &salida)));
                Ok(())
            }));
            if let Err(e) = core2.CallDevToolsProtocolMethod(
                &HSTRING::from("Page.captureScreenshot"),
                &HSTRING::from(r#"{"format":"png","fromSurface":true}"#),
                &pagina,
            ) {
                avisar(&fin_a, Err(e.to_string()));
            }
            Ok(())
        }));
        let parametros = format!(r#"{{"width":{ancho},"height":{alto},"deviceScaleFactor":2,"mobile":false}}"#);
        if let Err(e) = core.CallDevToolsProtocolMethod(&HSTRING::from("Emulation.setDeviceMetricsOverride"), &HSTRING::from(parametros), &tam) {
            avisar(&fin_wv, Err(e.to_string()));
        }
    });
    if let Err(e) = r {
        avisar(&fin, Err(e.to_string()));
    }
}

fn guardar_png(json: &str, salida: &str) -> Result<(), String> {
    let v: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let b64 = v.get("data").and_then(|d| d.as_str()).ok_or("sin datos")?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?;
    if bytes.is_empty() {
        return Err("PNG vacio".into());
    }
    std::fs::write(salida, bytes).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodifica_el_png_de_la_respuesta() {
        let dir = std::env::temp_dir().join(format!("sfcal-cli-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let f = dir.join("a.png");
        guardar_png(r#"{"data":"iVBORw0KGgo="}"#, f.to_str().unwrap()).unwrap();
        assert_eq!(std::fs::read(&f).unwrap(), b"\x89PNG\r\n\x1a\n");
        assert!(guardar_png(r#"{"x":1}"#, f.to_str().unwrap()).is_err());
        assert!(guardar_png(r#"{"data":""}"#, f.to_str().unwrap()).is_err());
        let _ = std::fs::remove_dir_all(dir);
    }
}
