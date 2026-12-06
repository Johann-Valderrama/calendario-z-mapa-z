
use super::almacen::{Almacen, Carpeta, Listado, Pagina, ResumenPagina};
use super::error::{Codigo, ErrorBiblioteca, Resultado};
use super::rutas::{self, Rutas};
use std::sync::{Mutex, MutexGuard};
use tauri::State;

pub struct Estado {
    rutas: Resultado<Rutas>,
    almacen: Option<Mutex<Almacen>>,
}

impl Estado {
    pub fn desde_entorno() -> Self {
        let args: Vec<String> = std::env::args().collect();
        #[cfg(target_os = "macos")]
        let base = std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join("Library/Application Support").into_os_string());
        #[cfg(not(target_os = "macos"))]
        let base = std::env::var_os("APPDATA");
        let rutas = rutas::resolver(&args, base);
        let almacen = rutas.as_ref().ok().map(|r| Mutex::new(Almacen::new(r.biblioteca.clone(), r.solo_lectura)));
        Self { rutas, almacen }
    }

    fn almacen(&self) -> Resultado<MutexGuard<'_, Almacen>> {
        let m = self.almacen.as_ref().ok_or_else(|| self.rutas.clone().err().expect("sin almacen hay error de ruta"))?;
        m.lock().map_err(|_| ErrorBiblioteca::nuevo(Codigo::Io, "La biblioteca quedó bloqueada por un fallo anterior; reinicia la app"))
    }
}

#[tauri::command]
pub async fn biblioteca_rutas(estado: State<'_, Estado>) -> Resultado<Rutas> {
    estado.rutas.clone()
}

#[tauri::command]
pub async fn biblioteca_listar(estado: State<'_, Estado>) -> Resultado<Listado> {
    estado.almacen()?.listar()
}

#[tauri::command]
pub async fn biblioteca_abrir(estado: State<'_, Estado>, id: String) -> Resultado<Pagina> {
    estado.almacen()?.abrir(&id)
}

#[tauri::command]
pub async fn biblioteca_version(estado: State<'_, Estado>, id: String) -> Resultado<f64> {
    estado.almacen()?.version(&id)
}

#[tauri::command]
pub async fn biblioteca_crear(
    estado: State<'_, Estado>,
    nombre: String,
    carpeta: Option<String>,
    documento: Option<String>,
) -> Resultado<ResumenPagina> {
    estado.almacen()?.crear(&nombre, carpeta.as_deref(), documento.as_deref())
}

#[tauri::command]
pub async fn biblioteca_guardar(estado: State<'_, Estado>, id: String, version_esperada: f64, documento: String) -> Resultado<f64> {
    estado.almacen()?.guardar(&id, version_esperada, &documento)
}

#[tauri::command]
pub async fn biblioteca_renombrar_pagina(estado: State<'_, Estado>, id: String, nombre: String) -> Resultado<f64> {
    estado.almacen()?.renombrar_pagina(&id, &nombre)
}

#[tauri::command]
pub async fn biblioteca_mover_pagina(estado: State<'_, Estado>, id: String, carpeta: Option<String>) -> Resultado<()> {
    estado.almacen()?.mover_pagina(&id, carpeta.as_deref())
}

#[tauri::command]
pub async fn biblioteca_borrar_pagina(estado: State<'_, Estado>, id: String) -> Resultado<()> {
    estado.almacen()?.borrar_pagina(&id)
}

#[tauri::command]
pub async fn biblioteca_crear_carpeta(estado: State<'_, Estado>, nombre: String, madre: Option<String>) -> Resultado<Carpeta> {
    estado.almacen()?.crear_carpeta(&nombre, madre.as_deref())
}

#[tauri::command]
pub async fn biblioteca_renombrar_carpeta(estado: State<'_, Estado>, id: String, nombre: String) -> Resultado<()> {
    estado.almacen()?.renombrar_carpeta(&id, &nombre)
}

#[tauri::command]
pub async fn biblioteca_mover_carpeta(estado: State<'_, Estado>, id: String, madre: Option<String>) -> Resultado<()> {
    estado.almacen()?.mover_carpeta(&id, madre.as_deref())
}

#[tauri::command]
pub async fn biblioteca_borrar_carpeta(estado: State<'_, Estado>, id: String) -> Resultado<()> {
    estado.almacen()?.borrar_carpeta(&id)
}
