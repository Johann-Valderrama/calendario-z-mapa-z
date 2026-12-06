
use super::error::{Codigo, ErrorBiblioteca, Resultado};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) enum Fallo {
    AMitad,
    AntesDeReemplazar,
    ReemplazoSilencioso,
}

pub(crate) fn escribir(destino: &Path, bytes: &[u8], fallo: Option<Fallo>) -> Resultado<()> {
    let dir = destino
        .parent()
        .ok_or_else(|| ErrorBiblioteca::nuevo(Codigo::Ruta, format!("Ruta sin carpeta: {}", destino.display())))?;
    fs::create_dir_all(dir)?;
    let nombre = destino.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = dir.join(format!(".{}.{}.tmp", nombre, uuid::Uuid::new_v4().simple()));

    let r = (|| -> io::Result<()> {
        let mut f = File::create_new(&tmp)?;
        if fallo == Some(Fallo::AMitad) {
            f.write_all(&bytes[..bytes.len() / 2])?;
            return Err(io::Error::other("fallo simulado a mitad de escritura"));
        }
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        match fallo {
            Some(Fallo::AntesDeReemplazar) => Err(io::Error::other("fallo simulado antes de reemplazar")),
            Some(Fallo::ReemplazoSilencioso) => Ok(()),
            _ => reemplazar(&tmp, destino),
        }
    })();
    let _ = fs::remove_file(&tmp);
    r?;

    match fs::read(destino) {
        Ok(leido) if leido == bytes => Ok(()),
        _ => Err(ErrorBiblioteca::nuevo(
            Codigo::SinEscritura,
            format!("No se escribió {}: el disco no tiene lo que se guardó", destino.display()),
        )),
    }
}

#[cfg(windows)]
fn reemplazar(origen: &Path, destino: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    const MOVEFILE_REPLACE_EXISTING: u32 = 0x1;
    const MOVEFILE_WRITE_THROUGH: u32 = 0x8;
    const ERROR_ACCESS_DENIED: i32 = 5;
    const ERROR_SHARING_VIOLATION: i32 = 32;
    #[link(name = "kernel32")]
    extern "system" {
        fn MoveFileExW(existente: *const u16, nuevo: *const u16, banderas: u32) -> i32;
    }
    fn largo(p: &Path) -> io::Result<Vec<u16>> {
        let w: Vec<u16> = std::path::absolute(p)?.as_os_str().encode_wide().collect();
        let pre = |s: &str| s.encode_utf16().collect::<Vec<u16>>();
        let mut v = if w.starts_with(&pre(r"\\?\")) {
            Vec::new()
        } else if w.starts_with(&pre(r"\\")) {
            let mut x = pre(r"\\?\UNC");
            x.extend_from_slice(&w[1..]);
            x.push(0);
            return Ok(x);
        } else {
            pre(r"\\?\")
        };
        v.extend_from_slice(&w);
        v.push(0);
        Ok(v)
    }
    let a = largo(origen)?;
    let b = largo(destino)?;
    let mut intento = 0;
    loop {
        let ok = unsafe { MoveFileExW(a.as_ptr(), b.as_ptr(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) };
        if ok != 0 {
            return Ok(());
        }
        let e = io::Error::last_os_error();
        let transitorio = matches!(e.raw_os_error(), Some(ERROR_ACCESS_DENIED | ERROR_SHARING_VIOLATION));
        if !transitorio || intento >= 10 {
            return Err(e);
        }
        intento += 1;
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
}

#[cfg(not(windows))]
fn reemplazar(origen: &Path, destino: &Path) -> io::Result<()> {
    fs::rename(origen, destino)
}
