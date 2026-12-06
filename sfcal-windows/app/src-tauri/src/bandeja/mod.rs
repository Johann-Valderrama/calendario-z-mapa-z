pub mod inicio;

use tauri::{Manager, Runtime, Window};

#[cfg_attr(target_os = "macos", allow(dead_code))]
pub fn mostrar_ventana<R: Runtime>(app: &impl Manager<R>) {
    if let Some(v) = app.get_webview_window("main") {
        let _ = v.unminimize();
        let _ = v.show();
        let _ = v.set_focus();
    }
}

#[cfg(not(target_os = "macos"))]
struct BandejaActiva;

#[cfg(not(target_os = "macos"))]
const ID_ICONO: &str = "sfcal";

pub fn salir<R: Runtime>(app: &tauri::AppHandle<R>) {
    #[cfg(not(target_os = "macos"))]
    let _ = app.remove_tray_by_id(ID_ICONO);
    app.exit(0);
}

#[cfg(not(target_os = "macos"))]
fn etiquetas(nombre: &str) -> (&'static str, String) {
    ("Abrir", format!("Salir de {nombre}"))
}

#[cfg(not(target_os = "macos"))]
pub fn instalar(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

    let (abrir, salir_texto) = etiquetas(crate::marca::nombre());
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "abrir", abrir, true, None::<&str>)?,
            &MenuItem::with_id(app, "salir", salir_texto, true, None::<&str>)?,
        ],
    )?;
    let mut ico = TrayIconBuilder::with_id(ID_ICONO)
        .tooltip(crate::marca::nombre())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, evento| match evento.id().as_ref() {
            "abrir" => mostrar_ventana(app),
            "salir" => salir(app),
            _ => {}
        })
        .on_tray_icon_event(|ico, evento| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = evento {
                mostrar_ventana(ico.app_handle());
            }
        });
    if let Some(icono) = app.default_window_icon() {
        ico = ico.icon(icono.clone());
    }
    ico.build(app)?;
    app.manage(BandejaActiva);
    Ok(())
}

pub fn al_cerrar(ventana: &Window) {
    #[cfg(target_os = "macos")]
    let _ = ventana.hide();
    #[cfg(not(target_os = "macos"))]
    {
        if ventana.try_state::<BandejaActiva>().is_some() {
            let _ = ventana.hide();
        } else {
            let _ = ventana.minimize();
        }
    }
}

#[cfg(test)]
mod tests {
    #[cfg(not(target_os = "macos"))]
    #[test]
    fn el_menu_lleva_el_nombre_de_la_marca() {
        assert_eq!(super::etiquetas("Calendario Z"), ("Abrir", "Salir de Calendario Z".to_string()));
    }
}
