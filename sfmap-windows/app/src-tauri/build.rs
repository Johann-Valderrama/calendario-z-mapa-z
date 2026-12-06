fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        tinta_swift();
    }
    let asociacion = tauri_build::InlinedPlugin::new()
        .commands(&["pendientes", "elegir_abrir", "elegir_guardar", "leer", "escribir", "revelar"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let argumentos = tauri_build::InlinedPlugin::new()
        .commands(&["terminar", "abrir_url"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let documentos = tauri_build::InlinedPlugin::new()
        .commands(&["raiz", "resolver", "leer_texto", "abrir_html", "cache_leer", "cache_guardar", "capturar_html"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let fuentes_dia = tauri_build::InlinedPlugin::new()
        .commands(&["calendario", "tareas", "completadas", "cerrar_tarea", "archivo", "cuentas"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let conexion = tauri_build::InlinedPlugin::new()
        .commands(&["abrir_app"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let nube = tauri_build::InlinedPlugin::new()
        .commands(&[
            "modo", "listar", "abrir", "version", "crear", "guardar", "renombrar_pagina", "mover_pagina", "borrar_pagina",
            "crear_carpeta", "renombrar_carpeta", "mover_carpeta", "borrar_carpeta", "mrr",
        ])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let relanzar = tauri_build::InlinedPlugin::new()
        .commands(&["hay_version_nueva", "relanzar_si_hay", "modo_utileria", "ruta_actual", "carpeta_temporal", "leer_herramienta", "escribir_herramienta", "salir", "entorno", "stderr"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let medir = tauri_build::InlinedPlugin::new()
        .commands(&["salir"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let compilador = tauri_build::InlinedPlugin::new()
        .commands(&["recompilar"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    let puente = tauri_build::InlinedPlugin::new()
        .commands(&["iniciar", "leer_orden", "escribir_seleccion", "escribir_documento", "api_iniciar", "api_responder"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .plugin("asociacion", asociacion)
            .plugin("argumentos", argumentos)
            .plugin("compilador", compilador)
            .plugin("conexion", conexion)
            .plugin("documentos", documentos)
            .plugin("fuentes-dia", fuentes_dia)
            .plugin("medir", medir)
            .plugin("nube", nube)
            .plugin("puente", puente)
            .plugin("relanzar", relanzar),
    )
        .expect("error en tauri-build");
}

fn tinta_swift() {
    use std::process::Command;
    let fuentes = ["src/tinta_mac/Tinta.swift", "src/tinta_mac/TintaMac.swift"];
    for f in fuentes {
        println!("cargo:rerun-if-changed={f}");
    }
    let salida = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap());
    let arq = match std::env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64".to_string(),
        otra => otra.to_string(),
    };
    let ok = Command::new("xcrun")
        .args(["swiftc", "-emit-library", "-static", "-parse-as-library", "-O", "-swift-version", "5"])
        .args(["-module-name", "SfmapTinta", "-target", &format!("{arq}-apple-macosx15.0"), "-o"])
        .arg(salida.join("libsfmap_tinta.a"))
        .args(fuentes)
        .status()
        .expect("no se pudo correr swiftc (Xcode o Command Line Tools)");
    assert!(ok.success(), "swiftc fallo al compilar la tinta del Mac");
    let sdk = Command::new("xcrun").args(["--sdk", "macosx", "--show-sdk-path"]).output().expect("xcrun --show-sdk-path");
    let sdk = String::from_utf8(sdk.stdout).unwrap();
    println!("cargo:rustc-link-search=native={}", salida.display());
    println!("cargo:rustc-link-lib=static=sfmap_tinta");
    println!("cargo:rustc-link-search=native={}/usr/lib/swift", sdk.trim());
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
}
