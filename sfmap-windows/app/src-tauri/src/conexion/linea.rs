const VALORES: &[(&str, &[&str])] = &[
    ("--vista", &["mes", "semana", "cuatro", "dia"]),
    ("--ventana", &["semana", "mes", "trimestre"]),
];

pub fn valor_invalido(args: &[String]) -> Option<String> {
    for (opcion, validos) in VALORES {
        let Some(i) = args.iter().skip(1).position(|a| a == opcion) else { continue };
        let valor = args.get(i + 2);
        if valor.is_some_and(|v| validos.contains(&v.as_str())) {
            continue;
        }
        let dado = valor.map_or_else(|| "sin valor".to_string(), |v| format!("`{v}`"));
        return Some(format!("sfmap: `{opcion}` no acepta {dado}.\nValores válidos: {}", validos.join(", ")));
    }
    None
}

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
        let h = GetStdHandle(ERROR);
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
