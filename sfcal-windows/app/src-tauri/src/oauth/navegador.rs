use std::fs::OpenOptions;
use std::io::Write;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;

#[cfg(windows)]
const SIN_VENTANA: u32 = 0x0800_0000;

pub fn abrir(url: &str, prueba: Option<&Path>) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://127.0.0.1") || url.starts_with("http://localhost") || url.starts_with("http://[::1]")) {
        return Err("solo se abren direcciones https o de la propia máquina".into());
    }
    if let Some(archivo) = prueba {
        let mut f = OpenOptions::new().create(true).append(true).open(archivo).map_err(|e| e.to_string())?;
        return writeln!(f, "{url}").map_err(|e| e.to_string());
    }
    #[cfg(windows)]
    let mut orden = {
        let mut c = Command::new("rundll32.exe");
        c.args(["url.dll,FileProtocolHandler", url]).creation_flags(SIN_VENTANA);
        c
    };
    #[cfg(not(windows))]
    let mut orden = {
        let mut c = Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" });
        c.arg(url);
        c
    };
    orden
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("no pude abrir el navegador: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::CarpetaTemporal;

    #[test]
    fn en_prueba_agrega_la_url_al_archivo() {
        let t = CarpetaTemporal::nueva("navegador");
        let a = t.ruta().join("urls.txt");
        abrir("https://ejemplo.test/a?b=1&c=2", Some(&a)).unwrap();
        abrir("http://127.0.0.1:9/x", Some(&a)).unwrap();
        assert_eq!(std::fs::read_to_string(&a).unwrap(), "https://ejemplo.test/a?b=1&c=2\nhttp://127.0.0.1:9/x\n");
        assert!(abrir("file:///C:/Windows/notepad.exe", Some(&a)).is_err());
        assert!(abrir("http://evil.test/", Some(&a)).is_err());
    }
}
