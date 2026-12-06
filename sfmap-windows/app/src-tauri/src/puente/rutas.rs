use std::ffi::OsString;
use std::path::PathBuf;

#[derive(Debug, Clone, PartialEq)]
pub struct Rutas {
    pub datos: PathBuf,
    pub biblioteca: PathBuf,
    pub aislada: bool,
    pub casa: Option<PathBuf>,
}

pub fn resolver(args: &[String], base: Option<OsString>, casa: Option<OsString>, carpeta: &str) -> Option<Rutas> {
    let casa = casa.filter(|c| !c.is_empty()).map(PathBuf::from);
    if let Some(d) = args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1)) {
        let d = PathBuf::from(d);
        return Some(Rutas { datos: d.clone(), biblioteca: d, aislada: true, casa });
    }
    let datos = PathBuf::from(base.filter(|b| !b.is_empty())?).join(carpeta);
    Some(Rutas { biblioteca: datos.join("Biblioteca"), datos, aislada: false, casa })
}

pub fn del_proceso() -> Option<Rutas> {
    let args: Vec<String> = std::env::args().collect();
    let casa = std::env::var_os("HOME");
    #[cfg(target_os = "macos")]
    let base = casa.as_ref().map(|h| PathBuf::from(h).join("Library/Application Support").into_os_string());
    #[cfg(not(target_os = "macos"))]
    let base = std::env::var_os("APPDATA");
    resolver(&args, base, casa, &crate::marca::carpeta())
}

impl Rutas {
    pub fn puente(&self, nube: bool) -> PathBuf {
        if self.aislada || !nube {
            return self.biblioteca.join("Puente");
        }
        if cfg!(target_os = "macos") {
            if let Some(c) = &self.casa {
                return c.join(".config/sfmap");
            }
        }
        self.datos.join("Puente")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn con_local_dir_todo_vive_en_esa_carpeta() {
        let r = resolver(&a(&["sfmap", "--local-dir", "C:/t/b"]), Some("C:/AppData".into()), None, "sfmap").unwrap();
        assert_eq!((r.datos.clone(), r.aislada), (PathBuf::from("C:/t/b"), true));
        assert_eq!(r.puente(false), PathBuf::from("C:/t/b").join("Puente"));
        assert_eq!(r.puente(true), PathBuf::from("C:/t/b").join("Puente"));
    }

    #[test]
    fn sin_local_dir_la_carpeta_de_la_marca_y_el_puente_segun_haya_nube() {
        let r = resolver(&a(&["sfmap"]), Some("C:/AppData".into()), None, "mapa-z").unwrap();
        assert_eq!(r.datos, PathBuf::from("C:/AppData").join("mapa-z"));
        assert_eq!(r.puente(false), PathBuf::from("C:/AppData").join("mapa-z").join("Biblioteca").join("Puente"));
        if !cfg!(target_os = "macos") {
            assert_eq!(r.puente(true), PathBuf::from("C:/AppData").join("mapa-z").join("Puente"));
        }
        assert!(resolver(&a(&["sfmap"]), None, None, "sfmap").is_none());
    }
}
