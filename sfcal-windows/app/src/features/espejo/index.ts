import type { App } from "../app";
import { syncGoogleDe, type ClienteGCal } from "../sync-google";
import { todoistDe } from "../todoist";
import { TaskMirror } from "./espejo";

export { COLOR_ESPEJO, DESCRIPCION_ESPEJO, TaskMirror, type OpcionesEspejo } from "./espejo";

const porApp = new WeakMap<App, TaskMirror>();

export function espejoDe(app: App): TaskMirror | null {
  return porApp.get(app) ?? null;
}

export function clienteDelEspejo(app: App): ClienteGCal | null {
  const cuentas = app.tienda.accounts;
  const cuenta = cuentas.find((a) => a.id === "personal") ?? cuentas[0];
  return cuenta ? (syncGoogleDe(app)?.clienteDe(cuenta.id) ?? null) : null;
}

export function activarEspejo(app: App): () => void {
  const td = todoistDe(app);
  if (!td?.disponible) return () => {};
  const espejo = new TaskMirror({ fechas: app.fechas, preferencias: app.preferencias });
  porApp.set(app, espejo);
  const quitar = td.ponerEspejo(async ({ tasks, from, to }) => {
    const c = clienteDelEspejo(app);
    if (c) await espejo.reconcile(c, tasks, from, to);
  });
  return () => {
    quitar();
    if (porApp.get(app) === espejo) porApp.delete(app);
  };
}
