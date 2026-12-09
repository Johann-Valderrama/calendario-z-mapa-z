import type { App } from "../app";
import { crearClienteTodoist, type Transporte } from "./cliente";
import { EstadoTodoist } from "./estado";
import { transporteTauri } from "./transporte";

export type { CambiosTarea, PeticionTodoist, RespuestaTodoist, Transporte } from "./cliente";
export { ClienteTodoist, crearClienteTodoist, ErrorTodoist } from "./cliente";
export type { CambiosDeTarea, ContextoEspejo, ResultadoTarea, TareasDeUnDia } from "./estado";
export { EstadoTodoist, resultadoDeFallo } from "./estado";
export type { FechaTodoist } from "./fechas-todoist";
export { canon, formatoIngenuo, parseDue } from "./fechas-todoist";
export { guardarTokenTodoist } from "./guardar-token";
export { transporteTauri } from "./transporte";

const porApp = new WeakMap<App, EstadoTodoist>();

export function todoistDe(app: App): EstadoTodoist | null {
  return porApp.get(app) ?? null;
}

export function activarTodoist(app: App, opciones: { transporte?: Transporte; siempreDisponible?: boolean } = {}): EstadoTodoist {
  const cliente = app.tienda.todoistAvailable || opciones.siempreDisponible ? crearClienteTodoist(opciones.transporte ?? transporteTauri, app.fechas) : null;
  const estado = new EstadoTodoist(app, cliente);
  porApp.set(app, estado);
  app.ranuras.alInteractuar("completar-tarea", ({ tarea }) => {
    void estado.completeTask(tarea);
    return true;
  });
  app.alMontar(() => estado.iniciar());
  return estado;
}
