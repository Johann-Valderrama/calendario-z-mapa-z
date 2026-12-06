mod archivos;
mod instancia;
#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{plugin::TauriPlugin, Builder, Emitter, Manager, Runtime, Window};
use tauri_plugin_dialog::DialogExt;

const EVENTO: &str = "asociacion:archivos";

#[derive(Default)]
struct Cola(Mutex<Vec<String>>);

fn encolar<R: Runtime>(app: &tauri::AppHandle<R>, rutas: Vec<PathBuf>) -> bool {
    if rutas.is_empty() { return false; }
    let cola = app.state::<Cola>();
    let mut c = cola.0.lock().unwrap();
    c.extend(rutas.into_iter().map(|p| p.to_string_lossy().into_owned()));
    true
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    let args: Vec<String> = std::env::args().collect();
    let clave = if archivos::es_sin_ventana(&args) { None } else {
        let clave = archivos::clave_instancia("app.kitz.mapaz", &args);
        let _ = instancia::reclamar(&clave);
        Some(clave)
    };
    b.plugin(tauri_plugin_dialog::init()).plugin(plugin(args, clave))
}

fn plugin<R: Runtime>(args: Vec<String>, clave: Option<String>) -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("asociacion")
        .setup(move |app, _api| {
            app.manage(Cola::default());
            if clave.is_some() {
                let cwd = std::env::current_dir().unwrap_or_default();
                encolar(app, archivos::rutas_sfmap(&args, &cwd));
            }
            if let Some(clave) = &clave {
                let app = app.clone();
                instancia::escuchar(clave, Box::new(move |argv, cwd| {
                    recibir(&app, archivos::rutas_sfmap(&argv, &PathBuf::from(cwd)));
                }));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            pendientes, elegir_abrir, elegir_guardar, leer, escribir, revelar
        ])
        .build()
}

fn recibir<R: Runtime>(app: &tauri::AppHandle<R>, rutas: Vec<PathBuf>) {
    if app.try_state::<Cola>().is_some() && encolar(app, rutas) {
        let _ = app.emit_to("main", EVENTO, ());
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg(target_os = "macos")]
pub fn al_abrir_en_mac<R: Runtime>(app: &tauri::AppHandle<R>, urls: &[tauri::Url]) {
    let rutas: Vec<String> = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| p.to_string_lossy().into_owned()).collect();
    let argv: Vec<String> = std::iter::once(String::new()).chain(rutas).collect();
    recibir(app, archivos::rutas_sfmap(&argv, &PathBuf::from("/")));
}

#[tauri::command]
fn pendientes(cola: tauri::State<'_, Cola>) -> Vec<String> {
    std::mem::take(&mut *cola.0.lock().unwrap())
}

#[tauri::command]
async fn elegir_abrir<R: Runtime>(window: Window<R>) -> Option<String> {
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Importar .sfmap: se añadirá como un lienzo nuevo. Tus otros lienzos se conservan.")
        .add_filter(format!("Lienzo {}", window.app_handle().package_info().name), &["sfmap", "json"])
        .blocking_pick_file()
        .and_then(|f| f.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
async fn elegir_guardar<R: Runtime>(window: Window<R>, nombre: String, tipo: String, titulo: Option<String>) -> Result<Option<String>, String> {
    let (filtro, ext) = match tipo.as_str() {
        "sfmap" => (format!("Lienzo {}", window.app_handle().package_info().name), "sfmap"),
        "png" => ("Imagen PNG".to_string(), "png"),
        _ => return Err(format!("Tipo de archivo desconocido: {tipo}")),
    };
    let base = archivos::nombre_seguro(&nombre);
    let r = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(titulo.unwrap_or_else(|| "Guardar".into()))
        .set_can_create_directories(true)
        .add_filter(filtro, &[ext])
        .set_file_name(format!("{base}.{ext}"))
        .blocking_save_file()
        .and_then(|f| f.into_path().ok())
        .map(|p| archivos::con_extension(p, ext).to_string_lossy().into_owned());
    Ok(r)
}

#[tauri::command]
async fn leer(ruta: String) -> Result<String, String> {
    archivos::leer_texto(&PathBuf::from(ruta))
}

#[tauri::command]
async fn escribir(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(datos) = request.body() else {
        return Err("escribir espera bytes crudos".into());
    };
    let ruta = request
        .headers()
        .get("ruta")
        .and_then(|v| v.to_str().ok())
        .map(decodificar_uri)
        .ok_or_else(|| String::from("Falta la ruta de destino"))??;
    archivos::escribir_atomico(&PathBuf::from(ruta), datos)
}

pub(crate) fn decodificar_uri(s: &str) -> Result<String, String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let h = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok());
            match h { Some(v) => { out.push(v); i += 3; continue; } None => return Err("Ruta mal codificada".into()) }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8(out).map_err(|_| "Ruta mal codificada".into())
}

#[tauri::command]
async fn revelar(ruta: String) -> Result<(), String> {
    let p = PathBuf::from(&ruta);
    if !p.is_file() || !archivos::extension_escribible(&p) {
        return Err("No hay archivo que mostrar".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer")
            .raw_arg(format!("/select,\"{}\"", ruta.replace('"', "")))
            .spawn()
            .map_err(|e| format!("No se pudo abrir el Explorador: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &ruta])
            .spawn()
            .map_err(|e| format!("No se pudo abrir el Finder: {e}"))?;
    }
    Ok(())
}
