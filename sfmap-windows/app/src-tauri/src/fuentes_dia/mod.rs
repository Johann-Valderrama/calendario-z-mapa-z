mod errores;
mod google;
mod http;
mod rutas;
mod sfcal;
mod todoist;
#[cfg(test)]
mod tests;

use tauri::plugin::TauriPlugin;
use tauri::{Builder, Manager, Runtime, State};

struct Estado {
    http: reqwest::Client,
    entorno: rutas::Entorno,
    bases: http::Bases,
    sesiones: google::Sesiones,
}

impl Estado {
    fn google(&self) -> google::Contexto<'_> {
        google::Contexto { http: &self.http, entorno: &self.entorno, bases: &self.bases, sesiones: &self.sesiones }
    }

    fn todoist(&self) -> todoist::Contexto<'_> {
        todoist::Contexto { http: &self.http, entorno: &self.entorno, bases: &self.bases }
    }
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    b.plugin(plugin())
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("fuentes-dia")
        .setup(|app, _api| {
            let args: Vec<String> = std::env::args().collect();
            app.manage(Estado {
                http: http::cliente(),
                entorno: rutas::Entorno::real(),
                bases: http::Bases::desde_args(&args),
                sesiones: google::Sesiones::default(),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![calendario, tareas, completadas, cerrar_tarea, archivo, cuentas])
        .build()
}

#[tauri::command]
async fn calendario(estado: State<'_, Estado>, desde: String, hasta: String) -> Result<google::Lectura, String> {
    Ok(google::leer(&estado.google(), &desde, &hasta).await)
}

#[tauri::command]
async fn tareas(estado: State<'_, Estado>) -> Result<todoist::LecturaTareas, String> {
    Ok(todoist::tareas(&estado.todoist()).await)
}

#[tauri::command]
async fn completadas(estado: State<'_, Estado>, desde: String, hasta: String) -> Result<todoist::LecturaCompletadas, String> {
    Ok(todoist::completadas(&estado.todoist(), &desde, &hasta).await)
}

#[tauri::command]
async fn cerrar_tarea(estado: State<'_, Estado>, id: String) -> Result<Option<String>, String> {
    Ok(todoist::cerrar(&estado.todoist(), &id).await)
}

#[tauri::command]
fn cuentas(estado: State<'_, Estado>) -> sfcal::ResumenCuentas {
    sfcal::resumen_cuentas(estado.entorno.dir_sfcal().as_deref())
}

#[tauri::command]
fn archivo(estado: State<'_, Estado>, nombre: String) -> Result<sfcal::Archivo, String> {
    let fichero = match nombre.as_str() {
        "habitos" => "habitos.json",
        "filtro" => "filtro-tareas.json",
        otro => return Err(format!("archivo de Calendario Z desconocido: {otro}")),
    };
    let dir = estado.entorno.dir_sfcal();
    Ok(sfcal::archivo(dir.as_deref(), fichero, estado.entorno.rotulo_archivo_sfcal(fichero)))
}
