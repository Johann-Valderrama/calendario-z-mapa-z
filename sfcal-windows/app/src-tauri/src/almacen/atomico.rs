use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

static CONTADOR: AtomicU64 = AtomicU64::new(0);

fn sufijo() -> String {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0);
    let n = nanos ^ (std::process::id() as u64).rotate_left(20) ^ CONTADOR.fetch_add(1, Ordering::Relaxed).wrapping_mul(0x9e37_79b9);
    format!("{:06x}", n & 0xff_ffff)
}

pub fn escribir_atomico(destino: &Path, datos: &[u8], prefijo: &str) -> io::Result<()> {
    let dir = destino.parent().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "destino sin carpeta"))?;
    fs::create_dir_all(dir)?;
    let temporal: PathBuf = dir.join(format!("{prefijo}.tmp.{}", sufijo()));
    escribir_atomico_con(destino, datos, &temporal)
}

pub(crate) fn escribir_atomico_con(destino: &Path, datos: &[u8], temporal: &Path) -> io::Result<()> {
    let r = (|| {
        let mut f = fs::File::create(temporal)?;
        f.write_all(datos)?;
        f.sync_all()?;
        drop(f);
        fs::rename(temporal, destino)
    })();
    if r.is_err() {
        let _ = fs::remove_file(temporal);
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn escribe_y_reemplaza() {
        let t = CarpetaTemporal::nueva("atomico-ok");
        let destino = t.ruta().join("sub").join("a.json");
        escribir_atomico(&destino, b"uno", "a").unwrap();
        escribir_atomico(&destino, b"dos", "a").unwrap();
        assert_eq!(fs::read(&destino).unwrap(), b"dos");
        let n = fs::read_dir(destino.parent().unwrap()).unwrap().count();
        assert_eq!(n, 1);
    }

    #[test]
    fn fallo_al_crear_temporal_deja_intacto_el_anterior() {
        let t = CarpetaTemporal::nueva("atomico-temp-invalido");
        let destino = t.ruta().join("state.json");
        fs::write(&destino, b"ANTERIOR").unwrap();
        let temporal = t.ruta().join("no-existe").join("state.tmp.abcdef");
        assert!(escribir_atomico_con(&destino, b"NUEVO", &temporal).is_err());
        assert_eq!(fs::read(&destino).unwrap(), b"ANTERIOR");
        assert_eq!(fs::read_dir(t.ruta()).unwrap().count(), 1);
    }

    #[test]
    fn fallo_al_renombrar_borra_el_temporal_y_deja_intacto_el_anterior() {
        let t = CarpetaTemporal::nueva("atomico-rename-falla");
        let destino = t.ruta().join("state.json");
        fs::create_dir(&destino).unwrap();
        fs::write(destino.join("dentro.txt"), b"ANTERIOR").unwrap();
        let temporal = t.ruta().join("state.tmp.123456");
        assert!(escribir_atomico_con(&destino, b"NUEVO", &temporal).is_err());
        assert!(!temporal.exists(), "el temporal debió borrarse");
        assert_eq!(fs::read(destino.join("dentro.txt")).unwrap(), b"ANTERIOR");
    }

    #[test]
    fn sufijos_distintos() {
        let a = sufijo();
        let b = sufijo();
        assert_eq!(a.len(), 6);
        assert_ne!(a, b);
    }
}
