
pub type AlRecibir = Box<dyn Fn(Vec<String>, String) + Send + Sync + 'static>;

#[cfg(windows)]
mod imp {
    use super::AlRecibir;
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::DataExchange::COPYDATASTRUCT;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::Threading::CreateMutexW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, CreateWindowExW, DefWindowProcW, FindWindowExW, GetWindowThreadProcessId,
        RegisterClassExW, SendMessageTimeoutW, HWND_MESSAGE, SMTO_NORMAL, WM_COPYDATA, WNDCLASSEXW,
    };

    const MARCA: usize = 0x5f3c_0001;
    const ESPERA_BUZON_MS: u64 = 8_000;
    const TOPE_ENVIO_MS: u32 = 10_000;

    static RECEPTOR: OnceLock<AlRecibir> = OnceLock::new();

    fn ancho(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub struct Candado(#[allow(dead_code)] isize);

    pub fn reclamar(clave: &str) -> Candado {
        let nombre = ancho(&format!("{clave}-mutex"));
        let h = unsafe { CreateMutexW(std::ptr::null(), 1, nombre.as_ptr()) };
        if unsafe { GetLastError() } != ERROR_ALREADY_EXISTS {
            return Candado(h as isize);
        }
        entregar(clave);
        std::process::exit(0);
    }

    fn entregar(clave: &str) {
        let clase = ancho(&format!("{clave}-buzon"));
        let fin = std::time::Instant::now() + std::time::Duration::from_millis(ESPERA_BUZON_MS);
        let mut hwnd: HWND = std::ptr::null_mut();
        while hwnd.is_null() && std::time::Instant::now() < fin {
            hwnd = unsafe { FindWindowExW(HWND_MESSAGE, std::ptr::null_mut(), clase.as_ptr(), std::ptr::null()) };
            if hwnd.is_null() { std::thread::sleep(std::time::Duration::from_millis(50)); }
        }
        if hwnd.is_null() {
            eprintln!("[sfmap] hay otra ventana con esta biblioteca, pero no respondio: no se entrego el archivo");
            return;
        }
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
        if pid != 0 { unsafe { AllowSetForegroundWindow(pid) }; }
        let mut datos = std::env::current_dir().unwrap_or_default().to_string_lossy().into_owned();
        for a in std::env::args_os() {
            datos.push('\0');
            datos.push_str(&a.to_string_lossy());
        }
        let cds = COPYDATASTRUCT { dwData: MARCA, cbData: datos.len() as u32, lpData: datos.as_ptr() as *mut _ };
        let ok = unsafe {
            SendMessageTimeoutW(hwnd, WM_COPYDATA, 0, &cds as *const _ as LPARAM, SMTO_NORMAL, TOPE_ENVIO_MS, std::ptr::null_mut())
        };
        if ok == 0 { eprintln!("[sfmap] la otra ventana no tomo el archivo a tiempo"); }
    }

    unsafe extern "system" fn proc_buzon(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
        if msg == WM_COPYDATA {
            let cds = unsafe { &*(lp as *const COPYDATASTRUCT) };
            if cds.dwData != MARCA { return 0; }
            let bytes = if cds.lpData.is_null() { &[][..] } else {
                unsafe { std::slice::from_raw_parts(cds.lpData as *const u8, cds.cbData as usize) }
            };
            let texto = String::from_utf8_lossy(bytes);
            let mut partes = texto.split('\0');
            let cwd = partes.next().unwrap_or_default().to_string();
            let args = partes.map(str::to_string).collect();
            if let Some(f) = RECEPTOR.get() { f(args, cwd); }
            return 1;
        }
        unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
    }

    pub fn escuchar(clave: &str, al_recibir: AlRecibir) {
        if RECEPTOR.set(al_recibir).is_err() { return; }
        let clase = ancho(&format!("{clave}-buzon"));
        unsafe {
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: 0,
                lpfnWndProc: Some(proc_buzon),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: GetModuleHandleW(std::ptr::null()),
                hIcon: std::ptr::null_mut(),
                hCursor: std::ptr::null_mut(),
                hbrBackground: std::ptr::null_mut(),
                lpszMenuName: std::ptr::null(),
                lpszClassName: clase.as_ptr(),
                hIconSm: std::ptr::null_mut(),
            };
            RegisterClassExW(&wc);
            let h = CreateWindowExW(
                0, clase.as_ptr(), std::ptr::null(), 0, 0, 0, 0, 0, HWND_MESSAGE, std::ptr::null_mut(),
                GetModuleHandleW(std::ptr::null()), std::ptr::null(),
            );
            if h.is_null() { eprintln!("[sfmap] no se pudo crear el buzon de instancia unica"); }
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::AlRecibir;
    pub struct Candado;
    pub fn reclamar(_clave: &str) -> Candado { Candado }
    pub fn escuchar(_clave: &str, _f: AlRecibir) {}
}

pub use imp::{escuchar, reclamar};
