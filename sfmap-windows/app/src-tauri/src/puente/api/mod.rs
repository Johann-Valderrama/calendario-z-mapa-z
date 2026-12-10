pub mod comun;
mod credencial;
mod herramientas;
mod http;
mod idempotencia;
mod imagen;
pub mod mcp;
mod nucleo;
mod servidor;

use comun::{aleatorio_hex, ahora_s};
use nucleo::{Frontend, Nucleo};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Runtime};

pub const EVENTO: &str = "puente-api-peticion";

pub type Pendientes = Arc<Mutex<HashMap<String, Sender<Value>>>>;

struct PuenteTauri<R: Runtime> {
    app: AppHandle<R>,
    pendientes: Pendientes,
}

impl<R: Runtime> Frontend for PuenteTauri<R> {
    fn pedir(&self, mut carga: Value, espera: Duration) -> Option<Value> {
        let id = aleatorio_hex(8);
        let (tx, rx) = channel();
        self.pendientes.lock().ok()?.insert(id.clone(), tx);
        carga["id"] = Value::String(id.clone());
        let r = if self.app.emit(EVENTO, carga).is_ok() { rx.recv_timeout(espera).ok() } else { None };
        if let Ok(mut p) = self.pendientes.lock() {
            p.remove(&id);
        }
        r
    }
}

pub fn arrancar<R: Runtime>(app: AppHandle<R>, dir: &Path, pendientes: Pendientes) -> Result<(), String> {
    let (l, puerto) = servidor::abrir().map_err(|e| format!("No se pudo abrir la API local: {e}"))?;
    let cred = credencial::Credencial::nueva(puerto, ahora_s());
    cred.escribir(dir).map_err(|e| format!("No se pudo escribir api.json: {e}"))?;
    let nuc = Arc::new(Nucleo::nuevo(
        dir.to_path_buf(),
        cred,
        idempotencia::Idempotencia::cargar(dir.join(idempotencia::ARCHIVO), ahora_s()),
        Box::new(PuenteTauri { app, pendientes }),
        true,
    ));
    servidor::servir(l, nuc.clone());
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let Ok(mut c) = nuc.cred.lock() else { return };
        if c.vencida(ahora_s()) {
            c.renovar(ahora_s());
            let _ = c.escribir(&nuc.dir);
        }
    });
    Ok(())
}

pub fn responder(pendientes: &Pendientes, id: &str, respuesta: Value) {
    if let Some(tx) = pendientes.lock().ok().and_then(|mut p| p.remove(id)) {
        let _ = tx.send(respuesta);
    }
}
