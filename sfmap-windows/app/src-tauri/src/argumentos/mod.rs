mod analisis;
mod opciones;
mod utileria;
mod ventana;

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Builder, Manager, PhysicalPosition, PhysicalSize, RunEvent, Runtime, WebviewWindow, WindowEvent};
use ventana::Guardado;

const ESPERA_GUARDAR_MS: u64 = 400;

struct EsCli(bool);

#[derive(Default)]
struct Recuerdo {
    generacion: AtomicU64,
    ruta: Option<PathBuf>,
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    let args: Vec<String> = std::env::args().collect();
    if let Some(malo) = opciones::primer_desconocido(&args) {
        consola::asegurar_salida();
        eprintln!("{}", opciones::mensaje(malo));
        std::process::exit(2);
    }
    let a = analisis::analizar(&args).con_cwd(&std::env::current_dir().unwrap_or_default());
    if a.cli.is_some() { consola::asegurar_salida(); }
    b.plugin(plugin(&args, a))
}

fn plugin<R: Runtime>(args: &[String], a: analisis::Argumentos) -> TauriPlugin<R> {
    let es_cli = a.cli.is_some();
    let script = format!(
        "window.__sfmapArgs=JSON.parse(decodeURIComponent(\"{}\"));",
        codificar(&serde_json::to_string(&a).unwrap_or_else(|_| "{}".into()))
    );
    let recuerdo = Arc::new(Recuerdo {
        ruta: ventana::ruta_estado(args, std::env::var_os("APPDATA")),
        ..Default::default()
    });
    let para_ventana = recuerdo.clone();
    let para_eventos = recuerdo.clone();
    tauri::plugin::Builder::<R>::new("argumentos")
        .js_init_script(script)
        .setup(move |app, _api| {
            app.manage(EsCli(es_cli));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![terminar, abrir_url])
        .on_window_ready(move |window| {
            if window.label() != "main" { return; }
            if es_cli {
                let _ = window.set_skip_taskbar(true);
                let _ = window.hide();
                return;
            }
            let recuerdo = para_ventana.ruta.as_deref().and_then(ventana::leer);
            let util = |m: &tauri::window::Monitor| { let a = m.work_area(); (a.position.x, a.position.y, a.size.width, a.size.height) };
            let pantallas: Vec<ventana::Pantalla> = window.available_monitors().unwrap_or_default().iter()
                .map(|m| ((m.position().x, m.position().y, m.size().width, m.size().height), util(m))).collect();
            let principal = window.primary_monitor().ok().flatten().map(|m| util(&m));
            let Some((x, y, ancho, alto)) = ventana::area_a_llenar(recuerdo, &pantallas, principal) else {
                let _ = window.center();
                return;
            };
            let _ = window.set_position(PhysicalPosition::new(x, y));
            if let (Ok(fuera), Ok(dentro)) = (window.outer_size(), window.inner_size()) {
                let marco = (fuera.width.saturating_sub(dentro.width), fuera.height.saturating_sub(dentro.height));
                let _ = window.set_size(PhysicalSize::new(ancho.saturating_sub(marco.0), alto.saturating_sub(marco.1)));
            }
        })
        .on_event(move |app, evento| {
            let RunEvent::WindowEvent { label, event, .. } = evento else { return };
            if label != "main" || para_eventos.ruta.is_none() { return; }
            match event {
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => guardar_pronto(app, &para_eventos),
                WindowEvent::CloseRequested { .. } => guardar_ya(app, &para_eventos),
                _ => {}
            }
        })
        .build()
}

fn codificar(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

fn capturar<R: Runtime>(w: &WebviewWindow<R>) -> Option<Guardado> {
    if w.is_minimized().unwrap_or(false) { return None; }
    let (p, m) = (w.outer_position().ok()?, w.current_monitor().ok()??);
    Some(Guardado { x: p.x, y: p.y, monitor: (m.position().x, m.position().y, m.size().width, m.size().height) })
}

fn escribir_ahora<R: Runtime>(app: &AppHandle<R>, r: &Recuerdo) {
    let (Some(ruta), Some(w)) = (r.ruta.as_deref(), app.get_webview_window("main")) else { return };
    let Some(g) = capturar(&w) else { return };
    if let Some(d) = ruta.parent() { let _ = std::fs::create_dir_all(d); }
    if let Err(e) = ventana::escribir(ruta, &g) { eprintln!("[sfmap] no se pudo guardar la ventana: {e}"); }
}

fn guardar_ya<R: Runtime>(app: &AppHandle<R>, r: &Arc<Recuerdo>) {
    r.generacion.fetch_add(1, Ordering::SeqCst);
    escribir_ahora(app, r);
}

fn guardar_pronto<R: Runtime>(app: &AppHandle<R>, r: &Arc<Recuerdo>) {
    let mia = r.generacion.fetch_add(1, Ordering::SeqCst) + 1;
    let (app, r) = (app.clone(), r.clone());
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(ESPERA_GUARDAR_MS));
        if r.generacion.load(Ordering::SeqCst) == mia { escribir_ahora(&app, &r); }
    });
}

#[tauri::command]
fn terminar<R: Runtime>(app: AppHandle<R>, cli: tauri::State<'_, EsCli>, codigo: i32, linea: String) -> Result<(), String> {
    if !cli.0 { return Err("`terminar` solo existe en los modos --portable-*".into()); }
    use std::io::Write;
    let mut o = std::io::stdout();
    let _ = writeln!(o, "{linea}");
    let _ = o.flush();
    app.exit(codigo);
    Ok(())
}

#[tauri::command]
fn abrir_url(url: String) -> Result<(), String> {
    let u = url.trim();
    let (esquema_ok, limpia) = (
        u.starts_with("http://") || u.starts_with("https://"),
        !u.chars().any(|c| c.is_whitespace() || c.is_control()),
    );
    if !esquema_ok || !limpia {
        return Err("Solo se pueden abrir enlaces web (http o https)".into());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", u])
            .spawn()
            .map_err(|e| format!("No se pudo abrir el navegador: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(u)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el navegador: {e}"))?;
    }
    Ok(())
}

mod consola {
    #[cfg(windows)]
    pub fn asegurar_salida() {
        use std::os::windows::io::AsRawHandle;
        #[link(name = "kernel32")]
        extern "system" {
            fn GetStdHandle(n: u32) -> isize;
            fn SetStdHandle(n: u32, h: isize) -> i32;
            fn AttachConsole(pid: u32) -> i32;
        }
        const SALIDA: u32 = -11i32 as u32;
        const ERROR: u32 = -12i32 as u32;
        const CONSOLA_DEL_PADRE: u32 = u32::MAX;
        unsafe {
            let h = GetStdHandle(SALIDA);
            if h != 0 && h != -1 { return; }
            if AttachConsole(CONSOLA_DEL_PADRE) == 0 { return; }
            if let Ok(f) = std::fs::OpenOptions::new().write(true).open("CONOUT$") {
                let r = f.as_raw_handle() as isize;
                SetStdHandle(SALIDA, r);
                SetStdHandle(ERROR, r);
                std::mem::forget(f);
            }
        }
    }
    #[cfg(not(windows))]
    pub fn asegurar_salida() {}
}

#[cfg(test)]
mod tests {
    use super::codificar;

    #[test]
    fn codificar_no_deja_barras_ni_comillas() {
        let c = codificar(r#"{"archivo":"C:\a\b.sfmap","n":"ñ"}"#);
        assert!(c.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '%'));
        assert!(c.contains("%5C"));
        assert!(c.contains("%C3%B1"));
    }
}
