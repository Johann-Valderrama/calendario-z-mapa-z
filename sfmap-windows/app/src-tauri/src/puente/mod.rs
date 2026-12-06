mod api;
mod rutas;

use api::comun::escribir_atomico;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Builder, Manager, Runtime, State};

struct Estado {
    rutas: Option<rutas::Rutas>,
    puente: Mutex<Option<PathBuf>>,
    pendientes: api::Pendientes,
    api: Mutex<bool>,
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    b.plugin(plugin())
}

pub fn correr_mcp_si_se_pide() -> Option<i32> {
    let args: Vec<String> = std::env::args().collect();
    if !args.iter().any(|a| a == api::mcp::ARG) {
        return None;
    }
    let Some(r) = rutas::del_proceso() else {
        eprintln!("[sfmap-mcp] No encuentro la carpeta de datos; arranca con --local-dir <ruta>.");
        return Some(1);
    };
    Some(api::mcp::correr(r.datos, &args))
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("puente")
        .setup(|app, _api| {
            app.manage(Estado { rutas: rutas::del_proceso(), puente: Mutex::new(None), pendientes: Default::default(), api: Mutex::new(false) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![iniciar, leer_orden, escribir_seleccion, escribir_documento, api_iniciar, api_responder])
        .build()
}

fn dir_puente(e: &Estado) -> Result<PathBuf, String> {
    e.puente.lock().map_err(|e| e.to_string())?.clone().ok_or_else(|| "El puente no se inició".to_string())
}

#[tauri::command]
fn iniciar(estado: State<'_, Estado>, nube: bool) -> Result<String, String> {
    let r = estado.rutas.as_ref().ok_or("No encuentro la carpeta de datos de Mapa Z")?;
    let dir = r.puente(nube);
    *estado.puente.lock().map_err(|e| e.to_string())? = Some(dir.clone());
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
fn leer_orden(estado: State<'_, Estado>) -> Result<Option<Value>, String> {
    let ruta = dir_puente(&estado)?.join("orden.json");
    let Ok(datos) = std::fs::read(&ruta) else { return Ok(None) };
    let _ = std::fs::remove_file(&ruta);
    Ok(serde_json::from_slice::<Value>(&datos).ok().filter(Value::is_object))
}

fn escribir(estado: &Estado, nombre: &str, dato: &Value) -> Result<(), String> {
    let ruta = dir_puente(estado)?.join(nombre);
    let texto = serde_json::to_vec(dato).map_err(|e| e.to_string())?;
    escribir_atomico(&ruta, &texto).map_err(|e| format!("No se pudo escribir {nombre}: {e}"))
}

#[tauri::command]
fn escribir_seleccion(estado: State<'_, Estado>, dato: Value) -> Result<(), String> {
    escribir(&estado, "seleccion.json", &dato)
}

#[tauri::command]
fn escribir_documento(estado: State<'_, Estado>, dato: Value) -> Result<(), String> {
    escribir(&estado, "documento.json", &dato)
}

#[tauri::command]
fn api_iniciar<R: Runtime>(app: AppHandle<R>, estado: State<'_, Estado>) -> Result<(), String> {
    let mut hecha = estado.api.lock().map_err(|e| e.to_string())?;
    if *hecha {
        return Ok(());
    }
    let r = estado.rutas.as_ref().ok_or("No encuentro la carpeta de datos de Mapa Z")?;
    api::arrancar(app.clone(), &r.datos, estado.pendientes.clone())?;
    *hecha = true;
    Ok(())
}

#[tauri::command]
fn api_responder(estado: State<'_, Estado>, id: String, respuesta: Value) {
    api::responder(&estado.pendientes, &id, respuesta);
}
