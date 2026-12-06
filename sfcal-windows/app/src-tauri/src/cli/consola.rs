use std::io::Write;

#[cfg(windows)]
mod sys {
    extern "system" {
        pub fn GetStdHandle(n: u32) -> isize;
        pub fn AttachConsole(pid: u32) -> i32;
    }
    pub const STD_OUTPUT_HANDLE: u32 = -11i32 as u32;
    pub const ATTACH_PARENT_PROCESS: u32 = u32::MAX;
}

#[cfg(windows)]
fn manejador_valido() -> bool {
    let h = unsafe { sys::GetStdHandle(sys::STD_OUTPUT_HANDLE) };
    h != 0 && h != -1
}

pub fn imprimir(lineas: &[String]) {
    let texto: String = lineas.iter().map(|l| format!("{l}\n")).collect();
    #[cfg(windows)]
    if !manejador_valido() {
        unsafe { sys::AttachConsole(sys::ATTACH_PARENT_PROCESS) };
        if let Ok(mut f) = std::fs::OpenOptions::new().write(true).open("CONOUT$") {
            let _ = f.write_all(texto.as_bytes());
            let _ = f.flush();
        }
        return;
    }
    let mut o = std::io::stdout().lock();
    let _ = o.write_all(texto.as_bytes());
    let _ = o.flush();
}
