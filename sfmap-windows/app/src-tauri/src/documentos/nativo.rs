use super::{protocolo, Estado};
use tauri::{Manager, Runtime, Webview};
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2NavigationStartingEventArgs;
use webview2_com::{take_pwstr, CallDevToolsProtocolMethodCompletedHandler, NavigationStartingEventHandler};
use windows::core::{HSTRING, PWSTR};

pub fn vigilar_marcos<R: Runtime>(webview: &Webview<R>) {
    let app = webview.app_handle().clone();
    let _ = webview.with_webview(move |pw| unsafe {
        let Ok(core) = pw.controller().CoreWebView2() else { return };
        let handler = NavigationStartingEventHandler::create(Box::new(move |_, args: Option<ICoreWebView2NavigationStartingEventArgs>| {
            let Some(args) = args else { return Ok(()) };
            let mut uri = PWSTR::null();
            args.Uri(&mut uri)?;
            let uri = take_pwstr(uri);
            let actual = app.state::<Estado>().actual.lock().unwrap().clone();
            if !protocolo::navegacion_permitida(&uri, actual.as_deref()) {
                args.SetCancel(true)?;
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_FrameNavigationStarting(&handler, &mut token);
    });
}

pub async fn capturar<R: Runtime>(webview: Webview<R>, parametros: String) -> Result<String, String> {
    let (tx, mut rx) = tauri::async_runtime::channel::<Result<String, String>>(1);
    webview
        .with_webview(move |pw| unsafe {
            let error = tx.clone();
            let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |r: windows::core::Result<()>, json: String| {
                let _ = tx.try_send(r.map(|_| json).map_err(|e| e.message()));
                Ok(())
            }));
            let r = pw.controller().CoreWebView2().and_then(|core| {
                core.CallDevToolsProtocolMethod(&HSTRING::from("Page.captureScreenshot"), &HSTRING::from(parametros), &handler)
            });
            if let Err(e) = r {
                let _ = error.try_send(Err(e.message()));
            }
        })
        .map_err(|e| e.to_string())?;
    let json = rx.recv().await.ok_or("La captura no respondio")??;
    let v: serde_json::Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
    v.get("data").and_then(|d| d.as_str()).map(str::to_string).ok_or_else(|| "La captura no trajo imagen".to_string())
}
