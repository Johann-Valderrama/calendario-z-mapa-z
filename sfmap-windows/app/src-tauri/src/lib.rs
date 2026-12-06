mod argumentos;
mod asociacion;
mod biblioteca;
mod compilador;
mod conexion;
mod documentos;
mod fuentes_dia;
mod marca;
mod medir;
mod nube;
mod portapapeles;
mod puente;
mod relanzar;
mod tinta_mac;

use biblioteca::comandos::*;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let contexto = tauri::generate_context!();
    marca::fijar(&contexto.package_info().name);
    if let Some(codigo) = puente::correr_mcp_si_se_pide() {
        std::process::exit(codigo);
    }
    let b = tauri::Builder::default();
    let b = asociacion::conectar(b);
    let b = argumentos::conectar(b);
    let b = conexion::conectar(b);
    let b = tinta_mac::conectar(b);
    let b = documentos::conectar(b);
    let b = fuentes_dia::conectar(b);
    let b = relanzar::conectar(b);
    let b = nube::conectar(b);
    let b = compilador::conectar(b);
    let b = medir::conectar(b);
    let b = puente::conectar(b);
    b.manage(biblioteca::Estado::desde_entorno())
        .invoke_handler(tauri::generate_handler![
            biblioteca_rutas,
            biblioteca_listar,
            biblioteca_abrir,
            biblioteca_version,
            biblioteca_crear,
            biblioteca_guardar,
            biblioteca_renombrar_pagina,
            biblioteca_mover_pagina,
            biblioteca_borrar_pagina,
            biblioteca_crear_carpeta,
            biblioteca_renombrar_carpeta,
            biblioteca_mover_carpeta,
            biblioteca_borrar_carpeta,
            tinta_mac::tinta_mac_armar,
            tinta_mac::tinta_mac_confirmar,
            tinta_mac::tinta_mac_terminar,
            tinta_mac::tinta_mac_rechazar,
            tinta_mac::tinta_mac_ocultar,
            tinta_mac::tinta_mac_cancelar,
            portapapeles::portapapeles_texto,
            portapapeles::portapapeles_imagen,
        ])
        .build(contexto)
        .expect("error al ejecutar Mapa Z")
        .run(|_app, _evento| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &_evento {
                asociacion::al_abrir_en_mac(_app, urls);
            }
        });
}
