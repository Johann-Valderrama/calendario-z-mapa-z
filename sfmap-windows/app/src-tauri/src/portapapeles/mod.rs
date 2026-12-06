#[cfg(target_os = "macos")]
mod mac;
#[cfg(windows)]
mod win;

#[cfg(target_os = "macos")]
use mac as sistema;
#[cfg(windows)]
use win as sistema;

#[cfg(not(any(windows, target_os = "macos")))]
mod sistema {
    pub fn texto() -> Option<String> {
        None
    }
    pub fn imagen() -> Option<Vec<u8>> {
        None
    }
}

const EXTENSIONES_IMAGEN: [&str; 9] = ["png", "jpg", "jpeg", "gif", "bmp", "tif", "tiff", "webp", "heic"];

fn es_imagen(ruta: &std::path::Path) -> bool {
    ruta.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| EXTENSIONES_IMAGEN.iter().any(|x| e.eq_ignore_ascii_case(x)))
}

fn bytes_de_archivo(ruta: &std::path::Path) -> Option<Vec<u8>> {
    if !es_imagen(ruta) {
        return None;
    }
    std::fs::read(ruta).ok().filter(|b| !b.is_empty())
}

#[cfg(any(test, target_os = "macos"))]
fn ruta_de_url(url: &str) -> Option<std::path::PathBuf> {
    let resto = url.trim().strip_prefix("file://")?;
    let resto = resto.strip_prefix("localhost").unwrap_or(resto);
    let b = resto.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = |c: u8| (c as char).to_digit(16);
        match (b[i], b.get(i + 1).and_then(|&c| hex(c)), b.get(i + 2).and_then(|&c| hex(c))) {
            (b'%', Some(h), Some(l)) => {
                out.push((h * 16 + l) as u8);
                i += 3;
            }
            (c, _, _) => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8(out).ok().map(std::path::PathBuf::from)
}

#[tauri::command]
pub fn portapapeles_texto() -> Option<String> {
    sistema::texto()
}

#[tauri::command]
pub fn portapapeles_imagen() -> tauri::ipc::Response {
    tauri::ipc::Response::new(sistema::imagen().unwrap_or_default())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::path::Path;

    fn carpeta(nombre: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("kit-6p2-{nombre}-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn reconoce_imagenes_por_extension_sin_distinguir_mayusculas() {
        assert!(es_imagen(Path::new("a.PNG")));
        assert!(es_imagen(Path::new("a.jpeg")));
        assert!(es_imagen(Path::new("a.b.webp")));
        assert!(!es_imagen(Path::new("a.pdf")));
        assert!(!es_imagen(Path::new("png")));
    }

    #[test]
    fn decodifica_la_url_de_archivo_del_finder() {
        assert_eq!(ruta_de_url("file:///Users/j/Mi%20foto%20%C3%B1.png"), Some(std::path::PathBuf::from("/Users/j/Mi foto ñ.png")));
        assert_eq!(ruta_de_url("file://localhost/tmp/a.png"), Some(std::path::PathBuf::from("/tmp/a.png")));
        assert_eq!(ruta_de_url("https://x/a.png"), None);
        assert_eq!(ruta_de_url("file:///tmp/100%.png"), Some(std::path::PathBuf::from("/tmp/100%.png")));
    }

    #[test]
    fn lee_los_bytes_de_una_imagen_y_descarta_lo_que_no_lo_es() {
        let d = carpeta("bytes");
        let png = d.join("uno.png");
        let txt = d.join("uno.txt");
        std::fs::write(&png, [0x89, 0x50, 0x4e, 0x47]).unwrap();
        std::fs::write(&txt, b"hola").unwrap();
        assert_eq!(bytes_de_archivo(&png), Some(vec![0x89, 0x50, 0x4e, 0x47]));
        assert_eq!(bytes_de_archivo(&txt), None);
        assert_eq!(bytes_de_archivo(&d.join("no-existe.png")), None);
        std::fs::remove_dir_all(&d).unwrap();
    }
}

