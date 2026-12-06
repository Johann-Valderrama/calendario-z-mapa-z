use block2::RcBlock;
use objc2::runtime::AnyObject;
use objc2::Message;
use objc2_app_kit::{
    NSWindow, NSWindowButton, NSWindowDidBecomeKeyNotification, NSWindowDidEndLiveResizeNotification, NSWindowDidExitFullScreenNotification,
    NSWindowDidResizeNotification,
};
use objc2_foundation::{NSNotification, NSNotificationCenter, NSOperationQueue, NSString};
use std::ptr::NonNull;
use tauri::{AppHandle, Manager};

const CENTRO_DESDE_ARRIBA: f64 = 23.0;
const ORIGEN_X: [f64; 3] = [7.0, 29.0, 49.0];

fn centrar_botones(ventana: &NSWindow) {
    let alto = ventana.frame().size.height;
    for (tipo, origen_x) in [NSWindowButton::CloseButton, NSWindowButton::MiniaturizeButton, NSWindowButton::ZoomButton].into_iter().zip(ORIGEN_X) {
        let Some(boton) = ventana.standardWindowButton(tipo) else { continue };
        let Some(padre) = (unsafe { boton.superview() }) else { continue };
        let marco = boton.frame();
        let en_ventana = padre.convertRect_toView(marco, None);
        let delta = CENTRO_DESDE_ARRIBA - (alto - (en_ventana.origin.y + en_ventana.size.height / 2.0));
        if delta.abs() <= 0.5 && (marco.origin.x - origen_x).abs() <= 0.5 {
            continue;
        }
        let mut nuevo = marco;
        nuevo.origin.x = origen_x;
        nuevo.origin.y += if padre.isFlipped() { delta } else { -delta };
        boton.setFrame(nuevo);
    }
}

pub fn instalar(app: &AppHandle) {
    let Some(ventana) = app.get_webview_window("main") else { return };
    let Ok(puntero) = ventana.ns_window() else { return };
    let Some(puntero) = NonNull::new(puntero.cast::<NSWindow>()) else { return };
    let ventana = unsafe { puntero.as_ref() }.retain();
    centrar_botones(&ventana);
    let centro = NSNotificationCenter::defaultCenter();
    let cola = NSOperationQueue::mainQueue();
    let re_maquetado = NSString::from_str("NSWindowDidLayoutNotification");
    let nombres: [&NSString; 5] = unsafe {
        [
            NSWindowDidResizeNotification,
            NSWindowDidBecomeKeyNotification,
            NSWindowDidEndLiveResizeNotification,
            NSWindowDidExitFullScreenNotification,
            &re_maquetado,
        ]
    };
    for nombre in nombres {
        let destino = ventana.clone();
        let diferido = RcBlock::new(move || centrar_botones(&destino));
        let cola_destino = cola.clone();
        let alerta = RcBlock::new(move |_: NonNull<NSNotification>| unsafe { cola_destino.addOperationWithBlock(&diferido) });
        let objeto: &AnyObject = &ventana;
        let _ = unsafe { centro.addObserverForName_object_queue_usingBlock(Some(nombre), Some(objeto), Some(&cola), &alerta) };
    }
}
