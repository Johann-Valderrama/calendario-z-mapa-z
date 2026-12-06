mod comun;
mod confirmaciones;
mod credencial;
mod herramientas;
mod http;
mod idempotencia;
pub mod mcp;
mod nucleo;
mod servidor;

use crate::almacen::Carpeta;
use comun::{aleatorio_hex, ahora_s};
use nucleo::{Frontend, Nucleo};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

pub const VARIABLE_PRUEBAS: &str = "SFCAL_SOLO_PRUEBAS";

#[derive(Default)]
pub struct EstadoApi {
    nucleo: Mutex<Option<Arc<Nucleo>>>,
    pendientes: Arc<Mutex<HashMap<String, Sender<Value>>>>,
}

struct PuenteTauri {
    app: AppHandle,
    pendientes: Arc<Mutex<HashMap<String, Sender<Value>>>>,
}

impl Frontend for PuenteTauri {
    fn pedir(&self, mut carga: Value, espera: Duration) -> Option<Value> {
        let id = aleatorio_hex(8);
        let (tx, rx) = channel();
        self.pendientes.lock().ok()?.insert(id.clone(), tx);
        carga["id"] = Value::String(id.clone());
        let r = if self.app.emit("api-peticion", carga).is_ok() { rx.recv_timeout(espera).ok() } else { None };
        if let Ok(mut p) = self.pendientes.lock() {
            p.remove(&id);
        }
        r
    }
}

fn modo_pruebas() -> bool {
    std::env::var(VARIABLE_PRUEBAS).as_deref() == Ok("1")
}

#[tauri::command]
pub fn api_listo(app: AppHandle, carpeta: State<'_, Carpeta>, estado: State<'_, EstadoApi>, cli: State<'_, crate::cli::EstadoCli>) -> Result<Value, String> {
    if cli.0.sin_ventana() {
        return Err("La API local solo corre con la ventana de Calendario Z.".into());
    }
    let mut n = estado.nucleo.lock().map_err(|e| e.to_string())?;
    if let Some(nuc) = n.as_ref() {
        return Ok(json!({ "modo_pruebas": nuc.modo_pruebas }));
    }
    let dir = carpeta.0.clone();
    let (l, puerto) = servidor::abrir().map_err(|e| format!("No se pudo abrir la API local: {e}"))?;
    let ahora = ahora_s();
    let cred = credencial::Credencial::nueva(puerto, credencial::leer_permitir_borrar(&dir), ahora);
    cred.escribir(&dir).map_err(|e| format!("No se pudo escribir api.json: {e}"))?;
    let puente = PuenteTauri { app: app.clone(), pendientes: estado.pendientes.clone() };
    let nuc = Arc::new(Nucleo::nuevo(
        dir.clone(),
        cred,
        idempotencia::Idempotencia::cargar(dir.join(idempotencia::ARCHIVO), ahora),
        confirmaciones::Confirmaciones::cargar(dir.join(confirmaciones::ARCHIVO)),
        modo_pruebas(),
        Box::new(puente),
        true,
    ));
    servidor::servir(l, nuc.clone());
    let renovar = nuc.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let mut c = match renovar.cred.lock() {
            Ok(c) => c,
            Err(_) => return,
        };
        if c.vencida(ahora_s()) {
            c.renovar(ahora_s());
            let _ = c.escribir(&renovar.dir);
        }
    });
    let modo = nuc.modo_pruebas;
    *n = Some(nuc);
    Ok(json!({ "modo_pruebas": modo }))
}

#[tauri::command]
pub fn api_responder(estado: State<'_, EstadoApi>, id: String, respuesta: Value) {
    if let Some(tx) = estado.pendientes.lock().ok().and_then(|mut p| p.remove(&id)) {
        let _ = tx.send(respuesta);
    }
}

#[tauri::command]
pub fn api_borrar_estado(carpeta: State<'_, Carpeta>) -> bool {
    credencial::leer_permitir_borrar(&carpeta.0)
}

#[tauri::command]
pub fn api_borrar_fijar(app: AppHandle, carpeta: State<'_, Carpeta>, valor: bool) -> Result<bool, String> {
    credencial::guardar_permitir_borrar(&carpeta.0, valor).map_err(|e| format!("No se pudo guardar el ajuste: {e}"))?;
    if let Some(nuc) = app.state::<EstadoApi>().nucleo.lock().ok().and_then(|n| n.clone()) {
        let mut c = nuc.cred.lock().map_err(|e| e.to_string())?;
        c.fijar_borrar(valor);
        c.escribir(&nuc.dir).map_err(|e| format!("No se pudo reescribir api.json: {e}"))?;
    }
    Ok(credencial::leer_permitir_borrar(&carpeta.0))
}
