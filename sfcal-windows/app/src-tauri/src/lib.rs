mod almacen;
mod api;
mod bandeja;
mod cli;
mod google;
#[cfg(target_os = "macos")]
mod idioma_mac;
mod marca;
#[cfg(target_os = "macos")]
mod menu_mac;
mod oauth;
mod peticion_vista;
mod todoist;
#[cfg(target_os = "macos")]
mod ventana_mac;

use std::path::{Path, PathBuf};
use tauri::Manager;

#[cfg(windows)]
fn nombre_carpeta(carpeta: &str) -> String {
    carpeta.to_string()
}
#[cfg(not(windows))]
fn nombre_carpeta(carpeta: &str) -> String {
    format!(".{carpeta}")
}

#[cfg(windows)]
const VAR_BASE: &str = "APPDATA";
#[cfg(not(windows))]
const VAR_BASE: &str = "HOME";

fn resolver_carpeta(args: &[String], base: Option<String>) -> String {
    resolver_carpeta_de(args, base, &marca::carpeta())
}

fn resolver_carpeta_de(args: &[String], base: Option<String>, carpeta: &str) -> String {
    if let Some(d) = args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1)) {
        return d.clone();
    }
    let base = base.map(PathBuf::from).unwrap_or_default();
    base.join(nombre_carpeta(carpeta)).to_string_lossy().into_owned()
}

fn resolver_ahora(args: &[String]) -> Option<String> {
    args.iter().position(|a| a == "--ahora").and_then(|i| args.get(i + 1)).cloned()
}

fn resolver_nombre_inicio(args: &[String]) -> Option<String> {
    args.iter().position(|a| a == "--nombre-inicio").and_then(|i| args.get(i + 1)).filter(|n| !n.is_empty()).cloned()
}

#[tauri::command]
fn ahora_fija() -> Option<String> {
    let args: Vec<String> = std::env::args().collect();
    resolver_ahora(&args)
}

#[tauri::command]
fn carpeta_datos() -> String {
    let args: Vec<String> = std::env::args().collect();
    resolver_carpeta(&args, std::env::var(VAR_BASE).ok())
}

#[tauri::command]
fn minimizar(ventana: tauri::WebviewWindow) {
    let _ = ventana.minimize();
}

#[tauri::command]
fn alternar_maximizada(ventana: tauri::WebviewWindow) {
    let _ = if ventana.is_maximized().unwrap_or(false) { ventana.unmaximize() } else { ventana.maximize() };
}

#[tauri::command]
fn salir(app: tauri::AppHandle) {
    bandeja::salir(&app);
}

fn es_instalado(exe: &Path, carpetas: &[Option<String>]) -> bool {
    carpetas.iter().flatten().any(|c| exe.starts_with(c))
}

#[cfg(windows)]
fn carpetas_de_instalacion() -> Vec<Option<String>> {
    vec![std::env::var("ProgramFiles").ok(), std::env::var("ProgramW6432").ok()]
}

#[cfg(not(windows))]
fn carpetas_de_instalacion() -> Vec<Option<String>> {
    vec![Some("/Applications".to_string()), std::env::var("HOME").ok().map(|h| format!("{h}/Applications"))]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    if cli::rechazar_desconocido(&args) {
        std::process::exit(cli::CODIGO_DESCONOCIDO);
    }
    let mut contexto = tauri::generate_context!();
    marca::fijar(&contexto.package_info().name);
    if args.iter().any(|a| a == api::mcp::ARG) {
        std::process::exit(api::mcp::correr(PathBuf::from(carpeta_datos()), &args));
    }
    let modo_cli = cli::modo(&args);
    if modo_cli == cli::Modo::Version {
        return cli::imprimir_version();
    }
    if cli::no_disponible(&modo_cli) {
        std::process::exit(2);
    }
    #[cfg(target_os = "macos")]
    idioma_mac::fijar();
    let aislado = args.iter().any(|a| a == "--local-dir") || modo_cli.sin_ventana();
    let instalado = !aislado
        && std::env::current_exe()
            .map(|e| es_instalado(&e, &carpetas_de_instalacion()))
            .unwrap_or(false);
    let mut app = tauri::Builder::default();
    if !aislado {
        app = app
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(v) = app.get_webview_window("main") {
                    let _ = v.unminimize();
                    let _ = v.show();
                    let _ = v.set_focus();
                }
            }))
            .plugin(
                tauri_plugin_window_state::Builder::new()
                    .with_state_flags(tauri_plugin_window_state::StateFlags::POSITION | tauri_plugin_window_state::StateFlags::SIZE | tauri_plugin_window_state::StateFlags::MAXIMIZED)
                    .build(),
            );
    }
    let nombre_inicio = resolver_nombre_inicio(&args).filter(|_| !modo_cli.sin_ventana());
    if instalado || nombre_inicio.is_some() {
        let mut inicio = tauri_plugin_autostart::Builder::new();
        if let Some(n) = &nombre_inicio {
            inicio = inicio.app_name(n.clone());
        }
        app = app.plugin(inicio.build());
    }
    cli::ocultar_ventana(&cli::modo(&args), contexto.config_mut());
    app.setup(move |app| {
        cli::armar(app.handle(), &modo_cli);
        #[cfg(target_os = "macos")]
        menu_mac::instalar(app.handle())?;
        #[cfg(target_os = "macos")]
        ventana_mac::instalar(app.handle());
        bandeja::inicio::primer_arranque(app.handle(), Path::new(&carpeta_datos()));
        #[cfg(not(target_os = "macos"))]
        if !modo_cli.sin_ventana() {
            if let Err(e) = bandeja::instalar(app.handle()) {
                eprintln!("[sfcal] sin ícono de bandeja: {e}");
            }
        }
        Ok(())
    })
        .manage(almacen::Carpeta(PathBuf::from(carpeta_datos())))
        .manage(cli::EstadoCli(cli::modo(&args)))
        .manage(oauth::EstadoConectar::default())
        .manage(google::EstadoGoogle::default())
        .manage(api::EstadoApi::default())
        .on_window_event(|ventana, evento| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = evento {
                api.prevent_close();
                bandeja::al_cerrar(ventana);
            }
        })
        .invoke_handler(tauri::generate_handler![
            carpeta_datos,
            ahora_fija,
            minimizar,
            alternar_maximizada,
            salir,
            peticion_vista::peticion_vista_consumir,
            bandeja::inicio::inicio_estado, bandeja::inicio::inicio_fijar, bandeja::inicio::inicio_visto,
            cli::cli_modo, cli::cli_terminar, cli::cli_capturar,
            almacen::leer_cache,
            almacen::guardar_cache,
            almacen::listar_cuentas,
            almacen::todoist_disponible,
            almacen::todoist::guardar_token_todoist,
            almacen::taller::modo_taller, almacen::taller::taller_leer_tareas, almacen::taller::taller_guardar_tareas,
            almacen::leer_preferencias,
            almacen::guardar_preferencias,
            todoist::todoist_pedir,
            google::google_pedir,
            api::api_listo, api::api_responder, api::api_borrar_estado, api::api_borrar_fijar,
            oauth::conectar_revisar_red, oauth::conectar_abrir_enlace, oauth::conectar_vigilar_descargas, oauth::conectar_buscar_llave, oauth::conectar_usar_llave_guardada, oauth::conectar_dar_permiso, oauth::conectar_reintentar_cuenta, oauth::conectar_cancelar, oauth::conectar_olvidar, oauth::conectar_borrar_llave
        ])
        .build(contexto)
        .expect("error al construir Calendario Z")
        .run(|_app, _evento| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _evento {
                if let Some(v) = _app.get_webview_window("main") {
                    let _ = v.unminimize();
                    let _ = v.show();
                    let _ = v.set_focus();
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_dir_gana() {
        let a: Vec<String> = ["sfcal.exe", "--local-dir", r"C:\tmp\x"].map(String::from).to_vec();
        assert_eq!(resolver_carpeta(&a, Some(r"C:\A".into())), r"C:\tmp\x");
    }

    #[test]
    fn ahora_fija_por_argumento() {
        let a: Vec<String> = ["sfcal.exe", "--local-dir", "x", "--ahora", "2026-12-09T10:30:00-05:00"].map(String::from).to_vec();
        assert_eq!(resolver_ahora(&a).as_deref(), Some("2026-12-09T10:30:00-05:00"));
        let b: Vec<String> = ["sfcal.exe", "--ahora"].map(String::from).to_vec();
        assert_eq!(resolver_ahora(&b), None);
        assert_eq!(resolver_ahora(&["sfcal.exe".to_string()]), None);
    }

    #[test]
    fn nombre_inicio_por_argumento() {
        let a: Vec<String> = ["sfcal.exe", "--local-dir", "x", "--nombre-inicio", "sfcal-prueba"].map(String::from).to_vec();
        assert_eq!(resolver_nombre_inicio(&a).as_deref(), Some("sfcal-prueba"));
        assert_eq!(resolver_nombre_inicio(&["sfcal.exe", "--nombre-inicio"].map(String::from)), None);
        assert_eq!(resolver_nombre_inicio(&["sfcal.exe", "--nombre-inicio", ""].map(String::from)), None);
        assert_eq!(resolver_nombre_inicio(&["sfcal.exe".to_string()]), None);
    }

    #[test]
    fn instalado_solo_bajo_applications() {
        let ap = [Some("/Applications".to_string()), Some("/Users/u/Applications".to_string()), None];
        assert!(es_instalado(Path::new("/Applications/sfcal.app/Contents/MacOS/sfcal"), &ap));
        assert!(es_instalado(Path::new("/Users/u/Applications/sfcal.app/Contents/MacOS/sfcal"), &ap));
        assert!(!es_instalado(Path::new("/Users/u/Downloads/sfcal.app/Contents/MacOS/sfcal"), &ap));
        assert!(!es_instalado(Path::new("/Applications2/sfcal"), &ap));
        assert!(!es_instalado(Path::new("/x/sfcal"), &[None, None]));
    }

    #[cfg(not(windows))]
    #[test]
    fn por_defecto_home_punto_sfcal() {
        let a: Vec<String> = vec!["sfcal".into()];
        assert_eq!(resolver_carpeta(&a, Some("/Users/u".into())), "/Users/u/.sfcal");
        let b: Vec<String> = ["sfcal", "--local-dir", "/tmp/x"].map(String::from).to_vec();
        assert_eq!(resolver_carpeta(&b, Some("/Users/u".into())), "/tmp/x");
    }

    #[cfg(windows)]
    #[test]
    fn instalado_solo_bajo_program_files() {
        let pf = [Some(r"C:\Program Files".to_string()), None];
        assert!(es_instalado(Path::new(r"C:\Program Files\sfcal\sfcal.exe"), &pf));
        assert!(!es_instalado(Path::new(r"C:\dev\sfcal\target\release\sfcal.exe"), &pf));
        assert!(!es_instalado(Path::new(r"C:\Program Files (x86)\sfcal\sfcal.exe"), &pf));
        assert!(!es_instalado(Path::new(r"C:\x\sfcal.exe"), &[None, None]));
    }

    #[test]
    fn la_carpeta_de_datos_de_cada_marca_sale_de_marcas_json() {
        let marcas: serde_json::Value = serde_json::from_str(include_str!("../../src/features/marca/marcas.json")).unwrap();
        let a: Vec<String> = ["sfcal", "--mcp"].map(String::from).to_vec();
        for (_, m) in marcas.as_object().unwrap() {
            let carpeta = m["carpeta"].as_str().unwrap();
            let r = resolver_carpeta_de(&a, Some("BASE".into()), carpeta);
            assert_eq!(Path::new(&r), Path::new("BASE").join(nombre_carpeta(carpeta)));
            assert!(r.ends_with(carpeta));
        }
    }

    #[cfg(windows)]
    #[test]
    fn por_defecto_appdata() {
        let a: Vec<String> = vec!["sfcal.exe".into()];
        assert_eq!(resolver_carpeta(&a, Some(r"C:\A".into())), r"C:\A\calendario-z");
    }
}
