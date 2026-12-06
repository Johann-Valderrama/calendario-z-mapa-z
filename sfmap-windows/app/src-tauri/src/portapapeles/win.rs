use super::bytes_de_archivo;
use std::ffi::OsString;
use std::os::windows::ffi::OsStringExt;
use std::path::PathBuf;
use std::ptr::null_mut;
use std::time::Duration;
use windows_sys::Win32::System::DataExchange::{CloseClipboard, GetClipboardData, OpenClipboard, RegisterClipboardFormatW};
use windows_sys::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};

const CF_DIB: u32 = 8;
const CF_UNICODETEXT: u32 = 13;
const CF_HDROP: u32 = 15;
const BI_BITFIELDS: u32 = 3;
const BI_ALPHABITFIELDS: u32 = 6;

struct Abierto;

impl Drop for Abierto {
    fn drop(&mut self) {
        unsafe { CloseClipboard() };
    }
}

fn abrir() -> Option<Abierto> {
    for _ in 0..10 {
        if unsafe { OpenClipboard(null_mut()) } != 0 {
            return Some(Abierto);
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    None
}

fn bytes(formato: u32) -> Option<Vec<u8>> {
    unsafe {
        let h = GetClipboardData(formato);
        if h.is_null() {
            return None;
        }
        let p = GlobalLock(h);
        if p.is_null() {
            return None;
        }
        let v = std::slice::from_raw_parts(p as *const u8, GlobalSize(h)).to_vec();
        GlobalUnlock(h);
        Some(v)
    }
}

fn u32_en(b: &[u8], i: usize) -> u32 {
    b.get(i..i + 4).map_or(0, |s| u32::from_le_bytes([s[0], s[1], s[2], s[3]]))
}

pub fn texto() -> Option<String> {
    let _a = abrir()?;
    let b = bytes(CF_UNICODETEXT)?;
    let u: Vec<u16> = b.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).take_while(|&c| c != 0).collect();
    Some(String::from_utf16_lossy(&u))
}

fn rutas_de_hdrop(b: &[u8]) -> Vec<PathBuf> {
    let inicio = u32_en(b, 0) as usize;
    let ancha = u32_en(b, 16) != 0;
    let Some(lista) = b.get(inicio..).filter(|_| inicio >= 20) else { return Vec::new() };
    if ancha {
        let u: Vec<u16> = lista.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        u.split(|&c| c == 0).take_while(|s| !s.is_empty()).map(|s| PathBuf::from(OsString::from_wide(s))).collect()
    } else {
        lista.split(|&c| c == 0).take_while(|s| !s.is_empty()).map(|s| PathBuf::from(String::from_utf8_lossy(s).into_owned())).collect()
    }
}

pub fn imagen() -> Option<Vec<u8>> {
    let _a = abrir()?;
    if let Some(b) = bytes(CF_HDROP) {
        if let Some(archivo) = rutas_de_hdrop(&b).first().and_then(|r| bytes_de_archivo(r)) {
            return Some(archivo);
        }
    }
    let nombre: Vec<u16> = "PNG\0".encode_utf16().collect();
    let png = unsafe { RegisterClipboardFormatW(nombre.as_ptr()) };
    if png != 0 {
        if let Some(b) = bytes(png).filter(|b| !b.is_empty()) {
            return Some(b);
        }
    }
    let dib = bytes(CF_DIB).filter(|b| b.len() > 40)?;
    let cabecera = u32_en(&dib, 0) as usize;
    let bits = dib.get(14).copied().unwrap_or(0) as u32 | (dib.get(15).copied().unwrap_or(0) as u32) << 8;
    let compresion = u32_en(&dib, 16);
    let usados = u32_en(&dib, 32);
    let mascaras = if cabecera == 40 && compresion == BI_BITFIELDS {
        12
    } else if cabecera == 40 && compresion == BI_ALPHABITFIELDS {
        16
    } else {
        0
    };
    let paleta = if bits != 0 && bits <= 8 { (if usados != 0 { usados } else { 1 << bits }) as usize * 4 } else { 0 };
    let desplazamiento = (14 + cabecera + mascaras + paleta) as u32;
    let mut bmp = Vec::with_capacity(14 + dib.len());
    bmp.extend_from_slice(b"BM");
    bmp.extend_from_slice(&((14 + dib.len()) as u32).to_le_bytes());
    bmp.extend_from_slice(&[0, 0, 0, 0]);
    bmp.extend_from_slice(&desplazamiento.to_le_bytes());
    bmp.extend_from_slice(&dib);
    Some(bmp)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn hdrop(rutas: &[&str], ancha: bool) -> Vec<u8> {
        let mut b = vec![0u8; 20];
        b[0..4].copy_from_slice(&20u32.to_le_bytes());
        b[16..20].copy_from_slice(&(ancha as u32).to_le_bytes());
        for r in rutas {
            if ancha {
                r.encode_utf16().chain([0]).for_each(|c| b.extend_from_slice(&c.to_le_bytes()));
            } else {
                b.extend_from_slice(r.as_bytes());
                b.push(0);
            }
        }
        b.extend_from_slice(if ancha { &[0, 0] } else { &[0] });
        b
    }

    #[test]
    fn lee_las_rutas_anchas_con_tildes_y_espacios() {
        let r = rutas_de_hdrop(&hdrop(&["C:\\Users\\Ñandú\\mi foto.png", "D:\\otra.jpg"], true));
        assert_eq!(r, vec![PathBuf::from("C:\\Users\\Ñandú\\mi foto.png"), PathBuf::from("D:\\otra.jpg")]);
    }

    #[test]
    fn lee_las_rutas_ansi() {
        assert_eq!(rutas_de_hdrop(&hdrop(&["C:\\a.png"], false)), vec![PathBuf::from("C:\\a.png")]);
    }

    #[test]
    fn un_hdrop_truncado_no_devuelve_rutas() {
        assert!(rutas_de_hdrop(&[1, 2, 3]).is_empty());
        assert!(rutas_de_hdrop(&[]).is_empty());
    }
}
