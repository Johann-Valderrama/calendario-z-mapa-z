mod consola;
mod modos;
mod version;

pub use modos::es_utileria;

use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Builder, Manager, Runtime, State};

const LIMITE_LECTURA: u64 = 128 * 1024 * 1024;
const VARIABLES_PERMITIDAS: &[&str] = &["SFMAP_SONDA_DIAL", "SFMAP_QA_PAGE"];
const ESPERA_SALIDA_MS: u64 = 400;

struct Utileria(Option<&'static str>);

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    let args: Vec<String> = std::env::args().collect();
    let modo = modos::modo_elegido(&args).filter(|_| es_utileria(&args));
    if modo.is_some() || con_escena() || std::env::var_os("SFMAP_SONDA_DIAL").is_some() { consola::asegurar_salida(); }
    b.plugin(plugin(modo))
}

fn plugin<R: Runtime>(modo: Option<&'static str>) -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("relanzar")
        .setup(move |app, _api| {
            app.manage(Utileria(modo));
            Ok(())
        })
        .on_window_ready(move |window| {
            if modo.is_some() && window.label() == "main" {
                let _ = window.set_skip_taskbar(true);
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            hay_version_nueva, relanzar_si_hay, modo_utileria, ruta_actual, carpeta_temporal, leer_herramienta, escribir_herramienta, salir, entorno, stderr
        ])
        .build()
}

fn exigir_utileria(u: &Utileria) -> Result<&'static str, String> {
    u.0.ok_or_else(|| "Solo existe en los modos de utileria de la linea de comandos".to_string())
}

fn con_escena() -> bool {
    std::env::args().any(|a| a == "--escena")
}

fn exigir_herramienta(u: &Utileria, escena: bool) -> Result<(), String> {
    if escena { Ok(()) } else { exigir_utileria(u).map(|_| ()) }
}

#[tauri::command]
fn modo_utileria(u: State<'_, Utileria>) -> Option<&'static str> {
    u.0
}

#[tauri::command]
fn ruta_actual(u: State<'_, Utileria>) -> Result<String, String> {
    exigir_herramienta(&u, con_escena())?;
    std::env::current_dir().map(|d| d.to_string_lossy().into_owned()).map_err(|e| e.to_string())
}

#[tauri::command]
fn carpeta_temporal(u: State<'_, Utileria>) -> Result<String, String> {
    exigir_herramienta(&u, con_escena())?;
    Ok(std::env::temp_dir().to_string_lossy().into_owned())
}

#[tauri::command]
async fn leer_herramienta(u: State<'_, Utileria>, ruta: String) -> Result<String, String> {
    exigir_herramienta(&u, con_escena())?;
    let p = PathBuf::from(&ruta);
    let meta = std::fs::metadata(&p).map_err(|_| format!("No se encontró el archivo «{ruta}»"))?;
    if !meta.is_file() || meta.len() > LIMITE_LECTURA {
        return Err(format!("«{ruta}» no es un archivo legible"));
    }
    let bytes = std::fs::read(&p).map_err(|e| format!("No se pudo leer «{ruta}»: {e}"))?;
    let sin_bom = bytes.strip_prefix(&[0xef, 0xbb, 0xbf][..]).unwrap_or(&bytes);
    String::from_utf8(sin_bom.to_vec()).map_err(|_| format!("«{ruta}» no es texto UTF-8"))
}

#[tauri::command]
async fn escribir_herramienta(u: State<'_, Utileria>, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    exigir_herramienta(&u, con_escena())?;
    let tauri::ipc::InvokeBody::Raw(datos) = request.body() else {
        return Err("escribir_herramienta espera bytes crudos".into());
    };
    let ruta = request
        .headers()
        .get("ruta")
        .and_then(|v| v.to_str().ok())
        .map(crate::asociacion::decodificar_uri)
        .ok_or_else(|| String::from("Falta la ruta de destino"))??;
    escribir_atomico(Path::new(&ruta), datos)
}

fn escribir_atomico(ruta: &Path, datos: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let dir = ruta.parent().filter(|d| !d.as_os_str().is_empty()).map(Path::to_path_buf).unwrap_or_else(|| PathBuf::from("."));
    let nombre = ruta.file_name().map(|n| n.to_string_lossy().into_owned()).ok_or("Ruta de destino inválida")?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("No se pudo crear «{}»: {e}", dir.display()))?;
    let tmp = dir.join(format!(".{nombre}.{}.tmp", std::process::id()));
    let escribir = || -> std::io::Result<()> {
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(datos)?;
        f.sync_all()?;
        drop(f);
        std::fs::rename(&tmp, ruta)
    };
    escribir().map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("No se pudo guardar «{nombre}»: {e}")
    })
}

#[tauri::command]
fn salir<R: Runtime>(app: AppHandle<R>, u: State<'_, Utileria>, codigo: i32, lineas: Vec<String>, errores: Vec<String>) -> Result<(), String> {
    exigir_utileria(&u)?;
    use std::io::Write;
    let mut e = std::io::stderr();
    for l in &errores {
        let _ = writeln!(e, "{l}");
    }
    let mut o = std::io::stdout();
    for l in &lineas {
        let _ = writeln!(o, "{l}");
    }
    let _ = o.flush();
    app.exit(codigo);
    Ok(())
}

#[tauri::command]
fn entorno(nombre: String) -> Result<Option<String>, String> {
    if !VARIABLES_PERMITIDAS.contains(&nombre.as_str()) {
        return Err(format!("La variable {nombre} no se puede leer desde la interfaz"));
    }
    Ok(std::env::var(&nombre).ok())
}

#[tauri::command]
fn stderr(linea: String) -> Result<(), String> {
    if std::env::var_os("SFMAP_SONDA_DIAL").is_none() && !con_escena() {
        return Err("La sonda no esta pedida (SFMAP_SONDA_DIAL o --escena)".into());
    }
    use std::io::Write;
    let mut e = std::io::stderr();
    let _ = writeln!(e, "{linea}");
    let _ = e.flush();
    Ok(())
}

fn es_mas_nuevo_que_el_arranque() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let modificado = std::fs::metadata(&exe).and_then(|m| m.modified()).ok()?;
    version::hay_version_nueva(modificado, version::arranque_del_proceso()).then_some(exe)
}

#[tauri::command]
fn hay_version_nueva() -> bool {
    es_mas_nuevo_que_el_arranque().is_some()
}

fn argumentos_de_relanzado(args: &[String]) -> Vec<String> {
    match args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1)) {
        Some(d) => vec!["--local-dir".to_string(), d.clone()],
        None => Vec::new(),
    }
}

#[tauri::command]
fn relanzar_si_hay<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    let Some(exe) = es_mas_nuevo_que_el_arranque() else { return Ok(false) };
    let args: Vec<String> = std::env::args().collect();
    lanzar_cuando_termine(&exe, &argumentos_de_relanzado(&args)).map_err(|e| format!("No se pudo relanzar: {e}"))?;
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(ESPERA_SALIDA_MS));
        app.exit(0);
    });
    Ok(true)
}

#[cfg(windows)]
fn linea_de_argumentos(args: &[String]) -> String {
    args.iter().map(|a| format!("\"{a}\"")).collect::<Vec<_>>().join(" ")
}

#[cfg(windows)]
fn lanzar_cuando_termine(exe: &Path, args: &[String]) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const SCRIPT: &str = "Wait-Process -Id ([int]$env:SFMAP_ESPERAR) -ErrorAction SilentlyContinue; \
        if ($env:SFMAP_ARGS) { Start-Process -FilePath $env:SFMAP_EXE -ArgumentList $env:SFMAP_ARGS } else { Start-Process -FilePath $env:SFMAP_EXE }";
    std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", SCRIPT])
        .env("SFMAP_ESPERAR", std::process::id().to_string())
        .env("SFMAP_EXE", exe)
        .env("SFMAP_ARGS", linea_de_argumentos(args))
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
}

#[cfg(target_os = "macos")]
fn lanzar_cuando_termine(exe: &Path, args: &[String]) -> std::io::Result<()> {
    let app = exe.ancestors().find(|p| p.extension().is_some_and(|e| e == "app")).unwrap_or(exe);
    let mut c = std::process::Command::new("open");
    c.arg("-n").arg(app);
    if !args.is_empty() {
        c.arg("--args").args(args);
    }
    c.spawn().map(|_| ())
}

#[cfg(not(any(windows, target_os = "macos")))]
fn lanzar_cuando_termine(exe: &Path, args: &[String]) -> std::io::Result<()> {
    std::process::Command::new(exe).args(args).spawn().map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn el_relanzado_conserva_solo_la_biblioteca_aislada() {
        assert_eq!(argumentos_de_relanzado(&a(&["sfmap.exe", "--local-dir", "C:\\t\\b", "--lateral", "id-de-pagina"])), a(&["--local-dir", "C:\\t\\b"]));
        assert!(argumentos_de_relanzado(&a(&["sfmap.exe", "--lateral"])).is_empty());
        assert!(argumentos_de_relanzado(&a(&["sfmap.exe", "--local-dir"])).is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn la_linea_de_relanzado_entrecomilla_cada_argumento() {
        assert_eq!(linea_de_argumentos(&a(&["--local-dir", "C:\\Mi carpeta\\b"])), "\"--local-dir\" \"C:\\Mi carpeta\\b\"");
        assert_eq!(linea_de_argumentos(&[]), "");
    }

    #[test]
    fn solo_las_variables_de_depuracion_se_leen() {
        assert!(entorno("PATH".into()).is_err());
        assert!(entorno("SFMAP_SONDA_DIAL".into()).is_ok());
        assert!(entorno("SFMAP_QA_PAGE".into()).is_ok());
    }

    #[test]
    fn fuera_de_un_modo_de_utileria_nada_responde() {
        assert!(exigir_utileria(&Utileria(None)).is_err());
        assert_eq!(exigir_utileria(&Utileria(Some("iconos"))), Ok("iconos"));
    }

    #[test]
    fn con_escena_las_herramientas_responden_sin_modo_de_utileria() {
        assert!(exigir_herramienta(&Utileria(None), false).is_err());
        assert!(exigir_herramienta(&Utileria(None), true).is_ok());
        assert!(exigir_herramienta(&Utileria(Some("iconos")), false).is_ok());
    }

    #[test]
    fn escribir_crea_las_carpetas_y_no_deja_temporales() {
        let base = std::env::temp_dir().join(format!("sfmap-7b-rust-{}", std::process::id()));
        let destino = base.join("a").join("b").join("salida.tsv");
        escribir_atomico(&destino, b"hola").unwrap();
        assert_eq!(std::fs::read(&destino).unwrap(), b"hola");
        escribir_atomico(&destino, b"otra").unwrap();
        assert_eq!(std::fs::read(&destino).unwrap(), b"otra");
        let sobran: Vec<_> = std::fs::read_dir(destino.parent().unwrap()).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(sobran.is_empty());
        let _ = std::fs::remove_dir_all(&base);
    }
}
