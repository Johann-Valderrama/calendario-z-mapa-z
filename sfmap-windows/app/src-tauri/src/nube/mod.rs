mod cliente;
pub(crate) mod config;
mod error;
mod mrr;
mod paginas;
mod tiempo;
#[cfg(test)]
mod tests;

use cliente::Cliente;
use config::{Entorno, Modo, ModoPublico};
use error::{Codigo, ErrorNube, Resultado};
use paginas::{Carpeta, Listado, Pagina, ResumenPagina, Sesion};
use tauri::plugin::TauriPlugin;
use tauri::{Builder, Manager, Runtime, State};

struct Estado {
    modo: Modo,
    entorno: Entorno,
    http: Option<reqwest::Client>,
    sesion: Option<Sesion>,
}

impl Estado {
    fn resolver(args: &[String], entorno: Entorno) -> Self {
        let modo = config::resolver(args, &entorno);
        let solo_lectura = args.iter().any(|a| a == "--escena" || a == "--sin-guardar");
        let (http, sesion) = match &modo {
            Modo::Nube(c) => {
                let h = cliente::http();
                let sesion = Sesion { cliente: Cliente::nuevo(h.clone(), c.url.clone(), c.llave.clone()), dueno: c.dueno.clone(), solo_lectura };
                (Some(h), Some(sesion))
            }
            _ => (None, None),
        };
        Self { modo, entorno, http, sesion }
    }

    fn sesion(&self) -> Resultado<&Sesion> {
        match (&self.sesion, &self.modo) {
            (Some(s), _) => Ok(s),
            (None, Modo::Incompleta(p)) => Err(ErrorNube::nuevo(Codigo::NubeIncompleta, p.clone())),
            _ => Err(ErrorNube::nuevo(Codigo::ModoLocal, "La nube no está configurada: Mapa Z trabaja con la biblioteca local")),
        }
    }

    async fn mrr(&self) -> mrr::LecturaMrr {
        match &self.http {
            Some(http) => mrr::leer(http, &self.entorno).await,
            None => mrr::LecturaMrr { filas: None, fallo: Some("sin nube: el MRR solo se lee con la nube configurada".into()) },
        }
    }
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    b.plugin(plugin())
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("nube")
        .setup(|app, _api| {
            let args: Vec<String> = std::env::args().collect();
            app.manage(Estado::resolver(&args, Entorno::real()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            modo,
            listar,
            abrir,
            version,
            crear,
            guardar,
            renombrar_pagina,
            mover_pagina,
            borrar_pagina,
            crear_carpeta,
            renombrar_carpeta,
            mover_carpeta,
            borrar_carpeta,
            mrr
        ])
        .build()
}

#[tauri::command]
fn modo(estado: State<'_, Estado>) -> ModoPublico {
    estado.modo.publico()
}

#[tauri::command]
async fn listar(estado: State<'_, Estado>) -> Resultado<Listado> {
    estado.sesion()?.listar().await
}

#[tauri::command]
async fn abrir(estado: State<'_, Estado>, id: String) -> Resultado<Pagina> {
    estado.sesion()?.abrir(&id).await
}

#[tauri::command]
async fn version(estado: State<'_, Estado>, id: String) -> Resultado<f64> {
    estado.sesion()?.version(&id).await
}

#[tauri::command]
async fn crear(estado: State<'_, Estado>, nombre: String, carpeta: Option<String>, documento: Option<String>) -> Resultado<ResumenPagina> {
    estado.sesion()?.crear(&nombre, carpeta.as_deref(), documento.as_deref()).await
}

#[tauri::command]
async fn guardar(estado: State<'_, Estado>, id: String, version_esperada: f64, documento: String) -> Resultado<f64> {
    estado.sesion()?.guardar(&id, version_esperada, &documento).await
}

#[tauri::command]
async fn renombrar_pagina(estado: State<'_, Estado>, id: String, nombre: String) -> Resultado<f64> {
    estado.sesion()?.renombrar_pagina(&id, &nombre).await
}

#[tauri::command]
async fn mover_pagina(estado: State<'_, Estado>, id: String, carpeta: Option<String>) -> Resultado<()> {
    estado.sesion()?.mover_pagina(&id, carpeta.as_deref()).await
}

#[tauri::command]
async fn borrar_pagina(estado: State<'_, Estado>, id: String) -> Resultado<()> {
    estado.sesion()?.borrar_pagina(&id).await
}

#[tauri::command]
async fn crear_carpeta(estado: State<'_, Estado>, nombre: String, madre: Option<String>) -> Resultado<Carpeta> {
    estado.sesion()?.crear_carpeta(&nombre, madre.as_deref()).await
}

#[tauri::command]
async fn renombrar_carpeta(estado: State<'_, Estado>, id: String, nombre: String) -> Resultado<()> {
    estado.sesion()?.renombrar_carpeta(&id, &nombre).await
}

#[tauri::command]
async fn mover_carpeta(estado: State<'_, Estado>, id: String, madre: Option<String>) -> Resultado<()> {
    estado.sesion()?.mover_carpeta(&id, madre.as_deref()).await
}

#[tauri::command]
async fn borrar_carpeta(estado: State<'_, Estado>, id: String) -> Resultado<()> {
    estado.sesion()?.borrar_carpeta(&id).await
}

#[tauri::command]
async fn mrr(estado: State<'_, Estado>) -> Resultado<mrr::LecturaMrr> {
    Ok(estado.mrr().await)
}
