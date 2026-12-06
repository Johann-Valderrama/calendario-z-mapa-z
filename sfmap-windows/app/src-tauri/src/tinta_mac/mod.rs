use serde::{Deserialize, Serialize};
use tauri::{plugin::TauriPlugin, Builder, Runtime};

#[derive(Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Trazo {
    grosor: f64,
    marcador: bool,
    color: [f64; 4],
    camara: Camara,
    origen: [f64; 2],
}

#[derive(Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Camara {
    x: f64,
    y: f64,
    zoom: f64,
    ancho: f64,
    alto: f64,
}

#[derive(Serialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct PuntoTinta {
    x: f64,
    y: f64,
    p: f64,
    ix: f64,
    iy: f64,
    t: f64,
}

#[cfg(target_os = "macos")]
impl Trazo {
    fn plano(&self) -> [f64; 13] {
        let (c, k, o) = (self.color, &self.camara, self.origen);
        let m = if self.marcador { 1.0 } else { 0.0 };
        [self.grosor, m, c[0], c[1], c[2], c[3], k.x, k.y, k.zoom, k.ancho, k.alto, o[0], o[1]]
    }
}

#[cfg(target_os = "macos")]
mod swift {
    use std::ffi::c_void;
    extern "C" {
        pub fn sfmap_tinta_instalar(web: *mut c_void);
        pub fn sfmap_tinta_armar(trazo: *const f64);
        pub fn sfmap_tinta_confirmar(trazo: *const f64);
        pub fn sfmap_tinta_terminar(salida: *mut f64, cabe: isize) -> isize;
        pub fn sfmap_tinta_rechazar();
        pub fn sfmap_tinta_ocultar();
        pub fn sfmap_tinta_cancelar();
    }
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    b.plugin(plugin())
}

fn plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("tinta-mac")
        .on_webview_ready(|_webview| {
            #[cfg(target_os = "macos")]
            let _ = _webview.with_webview(|w| unsafe { swift::sfmap_tinta_instalar(w.inner()) });
        })
        .build()
}

#[tauri::command]
pub fn tinta_mac_armar(trazo: Option<Trazo>) {
    #[cfg(target_os = "macos")]
    unsafe {
        let plano = trazo.as_ref().map(Trazo::plano);
        swift::sfmap_tinta_armar(plano.as_ref().map_or(std::ptr::null(), |p| p.as_ptr()));
    }
    let _ = trazo;
}

#[tauri::command]
pub fn tinta_mac_confirmar(trazo: Trazo) {
    #[cfg(target_os = "macos")]
    unsafe { swift::sfmap_tinta_confirmar(trazo.plano().as_ptr()) };
    let _ = trazo;
}

#[tauri::command]
pub fn tinta_mac_terminar() -> Vec<PuntoTinta> {
    #[cfg(target_os = "macos")]
    unsafe {
        let n = swift::sfmap_tinta_terminar(std::ptr::null_mut(), 0).max(0) as usize;
        let mut v = vec![0f64; n * 6];
        let m = swift::sfmap_tinta_terminar(v.as_mut_ptr(), n as isize).max(0) as usize;
        if m <= n {
            return v[..m * 6]
                .chunks_exact(6)
                .map(|c| PuntoTinta { x: c[0], y: c[1], p: c[2], ix: c[3], iy: c[4], t: c[5] })
                .collect();
        }
    }
    Vec::new()
}

#[tauri::command]
pub fn tinta_mac_rechazar() {
    #[cfg(target_os = "macos")]
    unsafe { swift::sfmap_tinta_rechazar() };
}

#[tauri::command]
pub fn tinta_mac_ocultar() {
    #[cfg(target_os = "macos")]
    unsafe { swift::sfmap_tinta_ocultar() };
}

#[tauri::command]
pub fn tinta_mac_cancelar() {
    #[cfg(target_os = "macos")]
    unsafe { swift::sfmap_tinta_cancelar() };
}
