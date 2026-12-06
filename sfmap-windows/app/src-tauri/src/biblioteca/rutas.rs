
use super::error::{Codigo, ErrorBiblioteca, Resultado};
use serde::Serialize;
use std::ffi::OsString;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Rutas {
    pub biblioteca: PathBuf,
    pub imagenes: PathBuf,
    pub aislada: bool,
    pub solo_lectura: bool,
}

pub fn resolver(args: &[String], appdata: Option<OsString>) -> Resultado<Rutas> {
    let solo_lectura = args.iter().any(|a| a == "--escena" || a == "--sin-guardar");
    let dir = args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1));
    if let Some(d) = dir {
        let biblioteca = PathBuf::from(d);
        return Ok(Rutas { imagenes: biblioteca.join("Imagenes"), biblioteca, aislada: true, solo_lectura });
    }
    let base = appdata
        .filter(|a| !a.is_empty())
        .map(|a| PathBuf::from(a).join(crate::marca::carpeta()))
        .ok_or_else(|| ErrorBiblioteca::nuevo(Codigo::Ruta, "No encuentro %APPDATA%; arranca con --local-dir <ruta>"))?;
    Ok(Rutas {
        biblioteca: base.join("Biblioteca"),
        imagenes: base.join("Imagenes"),
        aislada: false,
        solo_lectura,
    })
}
