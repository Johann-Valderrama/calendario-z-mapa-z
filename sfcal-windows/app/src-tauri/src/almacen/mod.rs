mod atomico;
pub mod cache;
pub mod cuentas;
pub mod preferencias;
pub mod taller;
pub mod todoist;

use std::path::PathBuf;
use tauri::State;

pub use cache::EstadoCache;
pub use cuentas::Cuenta;
pub use preferencias::Preferencias;

pub struct Carpeta(pub PathBuf);

#[tauri::command(async)]
pub fn leer_cache(carpeta: State<'_, Carpeta>) -> Result<Option<EstadoCache>, String> {
    cache::leer(&carpeta.0)
}

#[tauri::command(async)]
pub fn guardar_cache(carpeta: State<'_, Carpeta>, estado: EstadoCache) -> Result<(), String> {
    cache::escribir(&carpeta.0, &estado)
}

#[tauri::command]
pub fn listar_cuentas(carpeta: State<'_, Carpeta>) -> Vec<Cuenta> {
    cuentas::listar(&carpeta.0)
}

#[tauri::command]
pub fn todoist_disponible(carpeta: State<'_, Carpeta>) -> bool {
    todoist::disponible(&carpeta.0)
}

#[tauri::command]
pub fn leer_preferencias(carpeta: State<'_, Carpeta>) -> Result<Preferencias, String> {
    preferencias::leer(&carpeta.0)
}

#[tauri::command]
pub fn guardar_preferencias(carpeta: State<'_, Carpeta>, preferencias: Preferencias) -> Result<(), String> {
    preferencias::guardar(&carpeta.0, &preferencias)
}

#[cfg(test)]
pub(crate) mod prueba {
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::sync::atomic::{AtomicU32, Ordering};

    static N: AtomicU32 = AtomicU32::new(0);

    pub struct CarpetaTemporal(PathBuf);

    impl CarpetaTemporal {
        pub fn nueva(nombre: &str) -> Self {
            let p = std::env::temp_dir().join(format!(
                "sfcal-almacen-{nombre}-{}-{}",
                std::process::id(),
                N.fetch_add(1, Ordering::Relaxed)
            ));
            let _ = std::fs::remove_dir_all(&p);
            std::fs::create_dir_all(&p).unwrap();
            CarpetaTemporal(p)
        }
        pub fn ruta(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for CarpetaTemporal {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    pub fn generar_fixture(dir: &Path) {
        let gen = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../datos-ejemplo/generar-fixture.mjs");
        let out = Command::new("node")
            .arg(&gen)
            .arg(dir)
            .output()
            .unwrap_or_else(|e| panic!("no se pudo correr node (¿está en el PATH?): {e}"));
        assert!(out.status.success(), "generar-fixture falló: {}", String::from_utf8_lossy(&out.stderr));
    }
}
