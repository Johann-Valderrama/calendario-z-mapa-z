use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const LIMITE_BYTES: u64 = 128 * 1024 * 1024;

const CON_VALOR: &[&str] = &["--local-dir", "--tema", "--centrar", "--vista", "--ventana", "--portable-import", "--portable-export"];

pub fn es_sin_ventana(args: &[String]) -> bool {
    args.iter().skip(1).any(|a| a.starts_with("--portable-") || a == "--medir") || crate::relanzar::es_utileria(args)
}

fn es_sfmap(a: &str) -> bool {
    Path::new(a).extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("sfmap"))
}

pub fn rutas_sfmap(args: &[String], cwd: &Path) -> Vec<PathBuf> {
    let mut r = Vec::new();
    let mut saltar = false;
    for a in args.iter().skip(1) {
        if saltar { saltar = false; continue; }
        if CON_VALOR.contains(&a.as_str()) { saltar = true; continue; }
        if a.starts_with('-') || !es_sfmap(a) { continue; }
        let p = PathBuf::from(a);
        r.push(if p.is_absolute() { p } else { cwd.join(p) });
    }
    r
}

fn fnv1a(s: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

pub fn clave_instancia(identificador: &str, args: &[String]) -> String {
    let dir = args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1));
    let biblioteca = match dir {
        Some(d) => {
            let p = PathBuf::from(d);
            fs::canonicalize(&p).unwrap_or(p).to_string_lossy().to_lowercase()
        }
        None => String::from("%appdata%"),
    };
    format!("{identificador}-{:016x}", fnv1a(&biblioteca))
}

pub type Resultado<T> = Result<T, String>;

fn extension_de(ruta: &Path) -> String {
    ruta.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

pub fn leer_texto(ruta: &Path) -> Resultado<String> {
    let ext = extension_de(ruta);
    if ext != "sfmap" && ext != "json" {
        return Err("Solo se pueden importar archivos .sfmap o .json".into());
    }
    let meta = fs::metadata(ruta).map_err(|_| format!("No se encontró el archivo «{}»", nombre_de(ruta)))?;
    if !meta.is_file() {
        return Err(format!("«{}» no es un archivo", nombre_de(ruta)));
    }
    if meta.len() > LIMITE_BYTES {
        return Err("El archivo supera 128 MB".into());
    }
    let bytes = fs::read(ruta).map_err(|e| format!("No se pudo leer «{}»: {e}", nombre_de(ruta)))?;
    let sin_bom = bytes.strip_prefix(&[0xef, 0xbb, 0xbf][..]).unwrap_or(&bytes);
    String::from_utf8(sin_bom.to_vec()).map_err(|_| "El archivo está dañado: no es texto UTF-8".into())
}

fn nombre_de(ruta: &Path) -> String {
    ruta.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| ruta.to_string_lossy().into_owned())
}

pub fn extension_escribible(ruta: &Path) -> bool {
    matches!(extension_de(ruta).as_str(), "sfmap" | "png")
}

pub fn escribir_atomico(ruta: &Path, datos: &[u8]) -> Resultado<()> {
    if !extension_escribible(ruta) {
        return Err("Solo se pueden guardar archivos .sfmap o .png".into());
    }
    let dir = ruta.parent().filter(|d| !d.as_os_str().is_empty()).ok_or("Ruta de destino inválida")?;
    let tmp = dir.join(format!(".{}.{}.tmp", nombre_de(ruta), std::process::id()));
    let escribir = || -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(datos)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, ruta)
    };
    escribir().map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("No se pudo guardar «{}»: {e}", nombre_de(ruta))
    })
}

pub fn con_extension(ruta: PathBuf, ext: &str) -> PathBuf {
    if extension_de(&ruta) == ext { ruta } else {
        let mut s = ruta.into_os_string();
        s.push(".");
        s.push(ext);
        PathBuf::from(s)
    }
}

pub fn nombre_seguro(nombre: &str) -> String {
    let limpio: String = nombre
        .chars()
        .map(|c| if c.is_control() || "\\/:*?\"<>|".contains(c) { '-' } else { c })
        .collect();
    let limpio = limpio.trim().trim_end_matches(['.', ' ']).to_string();
    if limpio.is_empty() { "lienzo".into() } else { limpio }
}
