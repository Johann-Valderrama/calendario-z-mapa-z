use std::ffi::OsString;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Artefacto {
    pub archivo: PathBuf,
    pub carpeta: PathBuf,
    pub relativa: String,
    pub fragmento: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Motivo {
    Vacia,
    Absoluta,
    Esquema,
    Subir,
    NoEsHtml,
    Fuera,
    NoExiste,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErrorDoc {
    pub motivo: Motivo,
    pub mensaje: String,
}

pub fn raiz(sfmap_repo: Option<OsString>, appdata: Option<OsString>, home: Option<OsString>, carpeta: &str) -> Option<PathBuf> {
    if let Some(r) = sfmap_repo {
        return Some(PathBuf::from(r));
    }
    if cfg!(windows) {
        appdata.filter(|a| !a.is_empty()).map(|a| PathBuf::from(a).join(carpeta).join("Documentos"))
    } else {
        home.filter(|h| !h.is_empty())
            .map(|h| PathBuf::from(h).join("Library/Application Support").join(carpeta).join("Documentos"))
    }
}

pub fn es_html(ruta: &str) -> bool {
    tiene_extension(ruta.split('#').next().unwrap_or(ruta), &["html", "htm"])
}

pub fn tiene_extension(nombre: &str, permitidas: &[&str]) -> bool {
    Path::new(nombre)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| permitidas.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn error(motivo: Motivo, raiz: &Path, detalle: &str) -> ErrorDoc {
    let mensaje = format!(
        "{detalle}. Un doc: valido es una ruta relativa dentro de {} (por ejemplo doc:carpeta/archivo.html), sin «..», sin unidad ni barra inicial.",
        mostrar(raiz)
    );
    ErrorDoc { motivo, mensaje }
}

fn mostrar(p: &Path) -> String {
    let s = p.display().to_string();
    s.strip_prefix(r"\\?\").map(str::to_string).unwrap_or(s)
}

fn segmentos(nombre: &str) -> impl Iterator<Item = &str> {
    nombre.split(['/', '\\'])
}

fn sube(s: &str) -> bool {
    s.len() >= 2 && s.chars().all(|c| c == '.' || c == ' ')
}

pub fn resolver(ruta: &str, raiz: &Path, extensiones: &[&str]) -> Result<Artefacto, ErrorDoc> {
    let (nombre, fragmento) = match ruta.split_once('#') {
        Some((n, f)) => (n, Some(f.to_string())),
        None => (ruta, None),
    };
    if nombre.trim().is_empty() {
        return Err(error(Motivo::Vacia, raiz, "El doc: no trae ruta"));
    }
    if nombre.contains("://") {
        return Err(error(Motivo::Esquema, raiz, &format!("«{nombre}» es una direccion, no un documento local")));
    }
    if nombre.starts_with(['/', '\\']) || nombre.contains(':') {
        return Err(error(Motivo::Absoluta, raiz, &format!("«{nombre}» es una ruta absoluta")));
    }
    if segmentos(nombre).any(sube) {
        return Err(error(Motivo::Subir, raiz, &format!("«{nombre}» intenta salir de la carpeta de documentos")));
    }
    if !tiene_extension(nombre, extensiones) {
        return Err(error(Motivo::NoEsHtml, raiz, &format!("«{nombre}» no es un documento {}", extensiones.join("/"))));
    }
    let raiz_real = raiz
        .canonicalize()
        .map_err(|_| error(Motivo::NoExiste, raiz, "La carpeta de documentos no existe"))?;
    let unido = segmentos(nombre).filter(|s| !s.is_empty() && *s != ".").fold(raiz_real.clone(), |p, s| p.join(s));
    let archivo = unido
        .canonicalize()
        .map_err(|_| error(Motivo::NoExiste, raiz, &format!("No encuentro «{nombre}»")))?;
    if !dentro(&archivo, &raiz_real) {
        return Err(error(Motivo::Fuera, raiz, &format!("«{nombre}» apunta fuera de la carpeta de documentos")));
    }
    if !archivo.is_file() || std::fs::File::open(&archivo).is_err() {
        return Err(error(Motivo::NoExiste, raiz, &format!("No puedo leer «{nombre}»")));
    }
    let relativa = archivo
        .strip_prefix(&raiz_real)
        .map(|r| r.components().filter_map(|c| c.as_os_str().to_str()).collect::<Vec<_>>().join("/"))
        .unwrap_or_default();
    let carpeta = archivo.parent().map(Path::to_path_buf).unwrap_or_else(|| raiz_real.clone());
    Ok(Artefacto { archivo: sin_verbatim(archivo), carpeta, relativa, fragmento })
}

fn sin_verbatim(p: PathBuf) -> PathBuf {
    match p.to_str().and_then(|s| s.strip_prefix(r"\\?\")) {
        Some(s) if !s.starts_with("UNC\\") => PathBuf::from(s),
        _ => p,
    }
}

pub fn dentro(p: &Path, base: &Path) -> bool {
    let p = sin_verbatim(p.to_path_buf());
    let base = sin_verbatim(base.to_path_buf());
    let a: Vec<Component> = p.components().collect();
    let b: Vec<Component> = base.components().collect();
    a.len() > b.len() && a.iter().zip(b.iter()).all(|(x, y)| igual_componente(x, y))
}

fn igual_componente(x: &Component, y: &Component) -> bool {
    if cfg!(windows) {
        x.as_os_str().to_string_lossy().to_lowercase() == y.as_os_str().to_string_lossy().to_lowercase()
    } else {
        x == y
    }
}

pub fn archivo_en_carpeta(carpeta: &Path, relativa_url: &str) -> Option<PathBuf> {
    let decodificada = decodificar(relativa_url)?;
    if decodificada.contains(':') || decodificada.starts_with(['/', '\\']) {
        return None;
    }
    if segmentos(&decodificada).any(sube) {
        return None;
    }
    let base = carpeta.canonicalize().ok()?;
    let unido = segmentos(&decodificada).filter(|s| !s.is_empty() && *s != ".").fold(base.clone(), |p, s| p.join(s));
    let real = unido.canonicalize().ok()?;
    (dentro(&real, &base) && real.is_file()).then_some(real)
}

pub fn decodificar(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut salida = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = std::str::from_utf8(b.get(i + 1..i + 3)?).ok()?;
            salida.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else {
            salida.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(salida).ok()
}

#[cfg(all(test, windows))]
mod prueba_verbatim {
    use super::*;

    #[test]
    fn el_archivo_resuelto_no_lleva_el_prefijo_verbatim() {
        let d = std::env::temp_dir().join(format!("sfmap-verbatim-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a.html"), "x").unwrap();
        let a = resolver("a.html", &d, &["html"]).unwrap();
        let _ = std::fs::remove_dir_all(&d);
        assert!(!a.archivo.display().to_string().starts_with(r"\\?\"));
    }
}
