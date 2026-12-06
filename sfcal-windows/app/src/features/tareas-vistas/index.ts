import type { App, FuenteTareas, TareasDelDia } from "../app";
import { todoistDe } from "../todoist";
import "./tareas-vistas.css";
import { pintarBloque, pintarPastilla } from "./pintores";

const SIN_TAREAS: TareasDelDia = { conHora: [], sinHora: [] };

export function activarTareasVistas(app: App): () => void {
  const td = todoistDe(app);
  if (!td) return () => {};
  const fuente: FuenteTareas = {
    tasksOn: (dia) => td.tasksOn(dia),
    pintarBloque: (e, t, info) => pintarBloque(app, e, t, info),
    pintarPastilla: (e, t, info) => pintarPastilla(app, e, t, info),
    suscribir: (fn) => td.suscribir(fn),
    get error() {
      return td.error;
    },
  };
  return app.ranuras.ponerTareas(fuente);
}

export function tareasConFecha(app: App, dia: Date): TareasDelDia {
  return todoistDe(app)?.tasksOnSinFiltro(dia) ?? SIN_TAREAS;
}
