#[cfg(windows)]
mod captura;
mod consola;
mod opciones;

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::Manager;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "modo", rename_all = "kebab-case")]
pub enum Modo {
    Gui,
    Version,
    SyncOnce,
    Snapshot { vista: String, salida: String, light: bool },
    Roundtrip { calendario: String },
}

impl Modo {
    pub fn sin_ventana(&self) -> bool {
        !matches!(self, Modo::Gui | Modo::Version)
    }
}

pub struct EstadoCli(pub Modo);

static TERMINADO: AtomicBool = AtomicBool::new(false);

pub fn modo(args: &[String]) -> Modo {
    let resto = args.get(1..).unwrap_or(&[]);
    let pos = |f: &str| resto.iter().position(|a| a == f);
    if pos("--version").is_some() {
        return Modo::Version;
    }
    if let Some(i) = pos("--snapshot") {
        if resto.len() > i + 2 {
            return Modo::Snapshot { vista: resto[i + 1].clone(), salida: resto[i + 2].clone(), light: pos("--light").is_some() };
        }
    }
    if pos("--sync-once").is_some() {
        return Modo::SyncOnce;
    }
    if let Some(i) = pos("--roundtrip") {
        if resto.len() > i + 1 {
            return Modo::Roundtrip { calendario: resto[i + 1].clone() };
        }
    }
    Modo::Gui
}

pub fn rechazar_desconocido(args: &[String]) -> bool {
    let Some(malo) = opciones::primer_desconocido(args) else { return false };
    consola::imprimir(&[opciones::mensaje(malo)]);
    true
}

pub const CODIGO_DESCONOCIDO: i32 = opciones::CODIGO_SALIDA;

pub fn texto_version() -> String {
    format!("Calendario Z {}", env!("CARGO_PKG_VERSION"))
}

pub fn imprimir_version() {
    consola::imprimir(&[texto_version()]);
}

pub fn ocultar_ventana(modo: &Modo, config: &mut tauri::utils::config::Config) {
    if modo.sin_ventana() {
        for v in config.app.windows.iter_mut() {
            v.visible = false;
        }
    }
}

fn plazo(modo: &Modo) -> Duration {
    Duration::from_secs(match modo {
        Modo::SyncOnce => 180,
        Modo::Snapshot { .. } => 90,
        _ => 60,
    })
}

fn texto_de_plazo(modo: &Modo) -> Vec<String> {
    match modo {
        Modo::Snapshot { .. } => vec!["SNAPSHOT_FAIL".into()],
        Modo::Roundtrip { .. } => vec!["RT_FAIL tiempo agotado".into()],
        _ => vec!["errors: tiempo agotado".into()],
    }
}

pub fn armar(app: &tauri::AppHandle, modo: &Modo) {
    if !modo.sin_ventana() {
        return;
    }
    let (app, modo) = (app.clone(), modo.clone());
    std::thread::spawn(move || {
        std::thread::sleep(plazo(&modo));
        if !TERMINADO.swap(true, Ordering::SeqCst) {
            consola::imprimir(&texto_de_plazo(&modo));
            app.exit(1);
        }
    });
}

fn terminar(app: &tauri::AppHandle, lineas: &[String], codigo: i32) {
    if TERMINADO.swap(true, Ordering::SeqCst) {
        return;
    }
    consola::imprimir(lineas);
    app.exit(codigo);
}

#[tauri::command]
pub fn cli_modo(estado: tauri::State<EstadoCli>) -> Modo {
    estado.0.clone()
}

#[tauri::command]
pub fn cli_terminar(app: tauri::AppHandle, lineas: Vec<String>, codigo: i32) {
    if app.try_state::<EstadoCli>().map(|e| e.0.sin_ventana()) != Some(true) {
        return;
    }
    terminar(&app, &lineas, codigo);
}

pub fn no_disponible(modo: &Modo) -> bool {
    if cfg!(windows) || !matches!(modo, Modo::Snapshot { .. }) {
        return false;
    }
    consola::imprimir(&["--snapshot no está disponible en Mac todavía".to_string()]);
    true
}

#[cfg(windows)]
#[tauri::command]
pub fn cli_capturar(app: tauri::AppHandle, ventana: tauri::WebviewWindow, salida: String, ancho: u32, alto: u32) {
    let Some(Modo::Snapshot { .. }) = app.try_state::<EstadoCli>().map(|e| e.0.clone()) else { return };
    let app2 = app.clone();
    captura::capturar(&ventana, salida.clone(), ancho, alto, move |r| match r {
        Ok(()) => terminar(&app2, &[format!("SNAPSHOT_OK {salida}")], 0),
        Err(_) => terminar(&app2, &["SNAPSHOT_FAIL".into()], 1),
    });
}

#[cfg(not(windows))]
#[tauri::command]
pub fn cli_capturar(app: tauri::AppHandle, _ventana: tauri::WebviewWindow, _salida: String, _ancho: u32, _alto: u32) {
    terminar(&app, &["SNAPSHOT_FAIL".into()], 1);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn sin_argumentos_es_gui() {
        assert_eq!(modo(&a(&["sfcal.exe"])), Modo::Gui);
        assert_eq!(modo(&a(&["sfcal.exe", "--local-dir", "x", "--ahora", "2026-12-09T10:30:00-05:00"])), Modo::Gui);
    }

    #[test]
    fn version_antes_que_todo() {
        assert_eq!(modo(&a(&["sfcal.exe", "--sync-once", "--version"])), Modo::Version);
        assert_eq!(texto_version(), format!("Calendario Z {}", env!("CARGO_PKG_VERSION")));
    }

    #[test]
    fn snapshot_necesita_dos_argumentos_y_gana_a_sync_once() {
        let m = modo(&a(&["sfcal.exe", "--sync-once", "--snapshot", "week", "s.png", "--light"]));
        assert_eq!(m, Modo::Snapshot { vista: "week".into(), salida: "s.png".into(), light: true });
        assert_eq!(modo(&a(&["sfcal.exe", "--snapshot", "week", "s.png"])), Modo::Snapshot { vista: "week".into(), salida: "s.png".into(), light: false });
        assert_eq!(modo(&a(&["sfcal.exe", "--snapshot", "week"])), Modo::Gui);
        assert_eq!(modo(&a(&["sfcal.exe", "--sync-once", "--snapshot", "week"])), Modo::SyncOnce);
    }

    #[test]
    fn roundtrip_necesita_un_argumento() {
        assert_eq!(modo(&a(&["sfcal.exe", "--roundtrip", "cal-1"])), Modo::Roundtrip { calendario: "cal-1".into() });
        assert_eq!(modo(&a(&["sfcal.exe", "--roundtrip"])), Modo::Gui);
        assert_eq!(modo(&a(&["sfcal.exe", "--roundtrip", "c", "--sync-once"])), Modo::SyncOnce);
    }

    #[test]
    fn sin_ventana_solo_los_tres_modos() {
        assert!(!Modo::Gui.sin_ventana() && !Modo::Version.sin_ventana());
        assert!(Modo::SyncOnce.sin_ventana());
    }
}
