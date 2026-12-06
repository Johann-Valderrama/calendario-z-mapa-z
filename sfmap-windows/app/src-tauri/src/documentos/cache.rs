use std::ffi::OsString;
use std::path::{Path, PathBuf};

const FIRMA_PNG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

pub fn carpeta(localappdata: Option<OsString>, home: Option<OsString>, carpeta: &str, identificador: &str) -> Option<PathBuf> {
    if cfg!(windows) {
        localappdata.filter(|a| !a.is_empty()).map(|a| PathBuf::from(a).join(carpeta).join("cache"))
    } else {
        home.filter(|h| !h.is_empty()).map(|h| PathBuf::from(h).join("Library/Caches").join(identificador).join("html"))
    }
}

pub fn clave_valida(clave: &str) -> bool {
    clave.len() == 64 && clave.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn archivo(dir: &Path, clave: &str) -> Result<PathBuf, String> {
    if !clave_valida(clave) {
        return Err("La clave de la cache es el sha256 en hexadecimal (64 caracteres 0-9a-f)".into());
    }
    Ok(dir.join(format!("{clave}.png")))
}

pub fn leer(dir: &Path, clave: &str) -> Result<Option<Vec<u8>>, String> {
    let f = archivo(dir, clave)?;
    match std::fs::read(&f) {
        Ok(b) if b.starts_with(&FIRMA_PNG) => Ok(Some(b)),
        Ok(_) => Ok(None),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("No pude leer la cache {}: {e}", f.display())),
    }
}

pub fn guardar(dir: &Path, clave: &str, png: &[u8]) -> Result<(), String> {
    let f = archivo(dir, clave)?;
    if !png.starts_with(&FIRMA_PNG) {
        return Err("La cache de HTML solo guarda PNG".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("No pude crear {}: {e}", dir.display()))?;
    let tmp = dir.join(format!("{clave}.png.tmp"));
    std::fs::write(&tmp, png).map_err(|e| format!("No pude escribir {}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, &f).map_err(|e| format!("No pude reemplazar {}: {e}", f.display()))
}
