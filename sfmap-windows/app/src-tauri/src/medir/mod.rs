mod consola;

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Builder, Manager, Runtime, State};

struct Pedido(bool);

fn pedido(args: &[String]) -> bool {
    args.iter().skip(1).position(|a| a == "--medir").is_some_and(|i| args.get(i + 2).is_some())
}

pub fn conectar<R: Runtime>(b: Builder<R>) -> Builder<R> {
    let args: Vec<String> = std::env::args().collect();
    let medir = pedido(&args);
    if medir {
        consola::asegurar_salida();
    }
    b.plugin(plugin(medir))
}

fn plugin<R: Runtime>(medir: bool) -> TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("medir")
        .setup(move |app, _api| {
            app.manage(Pedido(medir));
            Ok(())
        })
        .on_window_ready(move |window| {
            if medir && window.label() == "main" {
                let _ = window.set_skip_taskbar(true);
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![salir])
        .build()
}

#[tauri::command]
fn salir<R: Runtime>(app: AppHandle<R>, pedido: State<'_, Pedido>, codigo: i32, lineas: Vec<String>) -> Result<(), String> {
    if !pedido.0 {
        return Err("`salir` solo existe con --medir".into());
    }
    use std::io::Write;
    let mut o = std::io::stdout();
    for l in &lineas {
        let _ = writeln!(o, "{l}");
    }
    let _ = o.flush();
    app.exit(codigo);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::pedido;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
    }

    #[test]
    fn solo_con_medir_y_su_id_se_pide() {
        assert!(pedido(&a(&["--medir", "id"])));
        assert!(pedido(&a(&["--local-dir", "d", "--medir", "id", "--zoom", "0.5"])));
        assert!(!pedido(&a(&["--medir"])));
        assert!(!pedido(&a(&["--lateral"])));
        assert!(!pedido(&a(&[])));
    }
}
