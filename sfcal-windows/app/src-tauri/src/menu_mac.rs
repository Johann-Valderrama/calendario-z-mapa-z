
use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, Runtime};

const PREFIJO: &str = "sf:";

type Item = (&'static str, &'static str, Option<&'static str>);

pub const CREAR: &[Item] = &[
    ("crear:ctrl-n", "Nuevo evento  (E)", Some("CmdOrCtrl+N")),
    ("tarea:nueva", "Nueva tarea Todoist  (R)", None),
];

pub const VER_VISTAS: &[Item] = &[
    ("modo:year", "Año (1)", None),
    ("modo:month", "Mes (2)", None),
    ("modo:week", "Semana (3)", None),
    ("modo:fourDay", "4 días (4)", None),
    ("modo:day", "Día (5)", None),
    ("modo:agenda", "Agenda (6)", None),
    ("modo:tasks", "Tareas (Y)", None),
    ("modo:kanban", "Flujo (K)", None),
    ("cromo:hoy", "Hoy (H)", None),
];

pub const VER_ZOOM: &[Item] = &[
    ("cromo:zoom-mas", "Acercar", Some("CmdOrCtrl+=")),
    ("cromo:zoom-menos", "Alejar", Some("CmdOrCtrl+-")),
    ("cromo:zoom-reset", "Tamaño real", Some("CmdOrCtrl+0")),
];

pub const VER_OTROS: &[Item] = &[
    ("cromo:lateral", "Mostrar/ocultar calendarios", Some("CmdOrCtrl+Shift+B")),
    ("cromo:tema", "Alternar tema  (T)", Some("CmdOrCtrl+Shift+T")),
    ("hoja-atajos:alternar", "Atajos de teclado", Some("CmdOrCtrl+/")),
];

fn item<R: Runtime>(app: &AppHandle<R>, (id, titulo, acel): &Item) -> tauri::Result<MenuItem<R>> {
    MenuItem::with_id(app, format!("{PREFIJO}{id}"), titulo, true, *acel)
}

fn submenu<R: Runtime>(app: &AppHandle<R>, titulo: &str, grupos: &[&[Item]]) -> tauri::Result<Submenu<R>> {
    let sub = Submenu::new(app, titulo, true)?;
    for (i, g) in grupos.iter().enumerate() {
        if i > 0 {
            sub.append(&PredefinedMenuItem::separator(app)?)?;
        }
        for it in g.iter() {
            sub.append(&item(app, it)?)?;
        }
    }
    Ok(sub)
}

pub fn id_de_atajo(id: &str) -> Option<&str> {
    id.strip_prefix(PREFIJO)
}

fn construir<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let nombre = app.package_info().name.clone();
    let sfcal = Submenu::with_items(
        app,
        &nombre,
        true,
        &[
            &PredefinedMenuItem::about(app, Some(&format!("Acerca de {nombre}")), None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, Some(&format!("Ocultar {nombre}")))?,
            &PredefinedMenuItem::hide_others(app, Some("Ocultar otros"))?,
            &PredefinedMenuItem::show_all(app, Some("Mostrar todo"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some(&format!("Salir de {nombre}")))?,
        ],
    )?;
    let edicion = Submenu::with_items(
        app,
        "Edición",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("Deshacer"))?,
            &PredefinedMenuItem::redo(app, Some("Rehacer"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some("Cortar"))?,
            &PredefinedMenuItem::copy(app, Some("Copiar"))?,
            &PredefinedMenuItem::paste(app, Some("Pegar"))?,
            &PredefinedMenuItem::select_all(app, Some("Seleccionar todo"))?,
        ],
    )?;
    let crear = submenu(app, "Crear", &[CREAR])?;
    let ver = submenu(app, "Ver", &[VER_VISTAS, VER_ZOOM, VER_OTROS])?;
    let ventana = Submenu::with_items(
        app,
        "Ventana",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("Minimizar"))?,
            &PredefinedMenuItem::maximize(app, Some("Zoom"))?,
        ],
    )?;
    Menu::with_items(app, &[&sfcal, &edicion, &crear, &ver, &ventana])
}

fn al_activar<R: Runtime>(app: &AppHandle<R>, evento: MenuEvent) {
    if let Some(id) = id_de_atajo(evento.id().as_ref()) {
        let _ = app.emit_to("main", "menu", id);
    }
}

pub fn instalar<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    app.set_menu(construir(app)?)?;
    app.on_menu_event(al_activar);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_de_atajo_solo_los_propios() {
        assert_eq!(id_de_atajo("sf:cromo:tema"), Some("cromo:tema"));
        assert_eq!(id_de_atajo("copy"), None);
    }

    #[test]
    fn ids_unicos_y_acelerador_sin_tecla_suelta() {
        let todos: Vec<&Item> = [CREAR, VER_VISTAS, VER_ZOOM, VER_OTROS].iter().flat_map(|g| g.iter()).collect();
        let mut ids: Vec<&str> = todos.iter().map(|i| i.0).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), todos.len());
        assert!(todos.iter().all(|i| i.2.map_or(true, |a| a.starts_with("CmdOrCtrl+"))));
    }

    #[test]
    fn todo_acelerador_se_lee() {
        for (id, _, acel) in [CREAR, VER_VISTAS, VER_ZOOM, VER_OTROS].iter().flat_map(|g| g.iter()) {
            if let Some(a) = acel {
                assert!(a.parse::<muda::accelerator::Accelerator>().is_ok(), "{id}: acelerador ilegible {a}");
            }
        }
    }
}
