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
