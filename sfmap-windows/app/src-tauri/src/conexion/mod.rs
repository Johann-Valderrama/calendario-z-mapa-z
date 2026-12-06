mod buscar;
mod linea;
mod peticion;
#[cfg(test)]
mod tests;

use serde::Serialize;
use std::path::Path;
use tauri::plugin::TauriPlugin;
use tauri::{Builder, Runtime};

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    let args: Vec<String> = std::env::args().collect();
    if let Some(m) = linea::valor_invalido(&args) {
        linea::asegurar_salida();
        eprintln!("{m}");
        std::process::exit(2);
    }
    b.plugin(plugin())
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("conexion")
        .invoke_handler(tauri::generate_handler![abrir_app])
        .build()
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Apertura {
    pub estado: &'static str,
    pub visible: String,
    pub motivo: Option<String>,
}

#[tauri::command]
fn abrir_app(nombre: String, vista: Option<String>) -> Apertura {
    abrir(&buscar::Entorno::real(), &nombre.to_lowercase(), vista.as_deref(), lanzar)
}

pub fn abrir(entorno: &buscar::Entorno, nombre: &str, vista: Option<&str>, lanzar: impl Fn(&Path) -> Result<(), String>) -> Apertura {
    let visible = if nombre == "sfcal" { entorno.visible_sfcal().to_string() } else { nombre.to_string() };
    if let (Some(v), Some(dir)) = (vista, entorno.dir_sfcal()) {
        if let Err(e) = peticion::escribir(&dir, v, peticion::cuando_ahora()) {
            eprintln!("[sfmap] no se pudo dejar la vista pedida: {e}");
        }
    }
    let Some(app) = entorno.buscar(nombre) else {
        return Apertura { estado: "no-encontrada", visible, motivo: None };
    };
    match lanzar(&app) {
        Ok(()) => Apertura { estado: "abriendo", visible, motivo: None },
        Err(e) => Apertura { estado: "fallo", visible, motivo: Some(e) },
    }
}

fn lanzar(app: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(app).spawn();
    #[cfg(not(target_os = "macos"))]
    let r = std::process::Command::new(app).current_dir(app.parent().unwrap_or(Path::new("."))).spawn();
    let mut hijo = r.map_err(|e| e.to_string())?;
    std::thread::spawn(move || hijo.wait());
    Ok(())
}
