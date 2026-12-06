use std::ffi::OsString;
use std::path::PathBuf;

pub const VARIABLE_PRUEBA: &str = "SFMAP_PRUEBA_SFCAL";

#[derive(Clone, Default)]
pub struct Entorno {
    pub windows: bool,
    pub appdata: Option<OsString>,
    pub home: Option<OsString>,
    pub program_files: Option<OsString>,
    pub instalado_en: Option<PathBuf>,
    pub prueba: Option<OsString>,
    pub carpeta: String,
}

impl Entorno {
    pub fn real() -> Self {
        let carpeta = crate::marca::carpeta();
        Self {
            windows: cfg!(windows),
            appdata: std::env::var_os("APPDATA"),
            home: std::env::var_os("HOME"),
            program_files: std::env::var_os("ProgramFiles"),
            instalado_en: registro::install_dir(pareja_visible(&carpeta)),
            prueba: std::env::var_os(VARIABLE_PRUEBA),
            carpeta,
        }
    }

    fn base(&self) -> Option<PathBuf> {
        let v = if self.windows { &self.appdata } else { &self.home };
        v.as_ref().filter(|b| !b.is_empty()).map(PathBuf::from)
    }

    pub fn dir_sfcal(&self) -> Option<PathBuf> {
        let nombre = pareja_carpeta(&self.carpeta);
        let n = if self.windows { nombre.to_string() } else { format!(".{nombre}") };
        self.base().map(|b| b.join(n))
    }

    pub fn visible_sfcal(&self) -> &'static str {
        pareja_visible(&self.carpeta)
    }

    pub fn candidatas(&self, nombre: &str) -> Vec<PathBuf> {
        if nombre == "todoist" && !self.windows {
            let mut v = vec![PathBuf::from("/Applications/Todoist.app")];
            if let Some(h) = self.home.as_ref().filter(|h| !h.is_empty()) {
                v.push(PathBuf::from(h).join("Applications").join("Todoist.app"));
            }
            return v;
        }
        if nombre != "sfcal" {
            return Vec::new();
        }
        if let Some(p) = self.prueba.as_ref().filter(|p| !p.is_empty()) {
            return vec![PathBuf::from(p)];
        }
        let visible = self.visible_sfcal();
        if self.windows {
            let mut v = Vec::new();
            if let Some(d) = &self.instalado_en {
                v.push(d.join(BINARIO));
            }
            if let Some(pf) = self.program_files.as_ref().filter(|p| !p.is_empty()) {
                v.push(PathBuf::from(pf).join(visible).join(BINARIO));
            }
            v
        } else {
            let mut v = Vec::new();
            if let Some(h) = self.home.as_ref().filter(|h| !h.is_empty()) {
                v.push(PathBuf::from(h).join("Applications").join(format!("{visible}.app")));
            }
            v.push(PathBuf::from("/Applications").join(format!("{visible}.app")));
            v
        }
    }

    pub fn buscar(&self, nombre: &str) -> Option<PathBuf> {
        self.candidatas(nombre).into_iter().find(|p| p.exists())
    }
}

const BINARIO: &str = "sfcal.exe";

fn pareja_carpeta(carpeta: &str) -> &'static str {
    if carpeta == "mapa-z" { "calendario-z" } else { "sfcal" }
}

fn pareja_visible(carpeta: &str) -> &'static str {
    if carpeta == "mapa-z" { "Calendario Z" } else { "sfcal" }
}

#[cfg(windows)]
mod registro {
    use std::os::windows::ffi::OsStringExt;
    use std::path::PathBuf;

    #[link(name = "advapi32")]
    extern "system" {
        fn RegGetValueW(clave: isize, sub: *const u16, valor: *const u16, banderas: u32, tipo: *mut u32, datos: *mut u8, tam: *mut u32) -> i32;
    }

    const HKCU: isize = 0x8000_0001u32 as i32 as isize;
    const SOLO_TEXTO: u32 = 0x0000_0002;

    fn ancho(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn install_dir(producto: &str) -> Option<PathBuf> {
        let sub = ancho(&format!("Software\\kitproductividad\\{producto}"));
        let valor = ancho("InstallDir");
        let mut tam: u32 = 0;
        let r = unsafe { RegGetValueW(HKCU, sub.as_ptr(), valor.as_ptr(), SOLO_TEXTO, std::ptr::null_mut(), std::ptr::null_mut(), &mut tam) };
        if r != 0 || tam < 2 {
            return None;
        }
        let mut buf = vec![0u16; (tam as usize).div_ceil(2)];
        let r = unsafe { RegGetValueW(HKCU, sub.as_ptr(), valor.as_ptr(), SOLO_TEXTO, std::ptr::null_mut(), buf.as_mut_ptr().cast(), &mut tam) };
        if r != 0 {
            return None;
        }
        let fin = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let s = std::ffi::OsString::from_wide(&buf[..fin]);
        if s.is_empty() { None } else { Some(PathBuf::from(s)) }
    }
}

#[cfg(not(windows))]
mod registro {
    pub fn install_dir(_producto: &str) -> Option<std::path::PathBuf> {
        None
    }
}
