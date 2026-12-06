import type { App } from "../app";
import type { TransporteGoogle } from "./cliente";
import { SyncGoogle } from "./sync";
import { transporteTauri } from "./transporte";

export type { ErrorTransporte, MetodoGoogle, PeticionGoogle, RespuestaGoogle, TransporteGoogle } from "./cliente";
export { ClienteGCal, encId } from "./cliente";
export { describir, SFError } from "./errores";
export type { GCalendarListItem, GEvent, GEventsPage, GEventTime } from "./gcal";
export { aplicarDelta, decodificarEvento, ordenEventos, toCalEvent } from "./gcal";
export { aCalendarInfo, MARCA_ESPEJO, ordenCalendarios } from "./calendarios";
export { ESPERA_MS, SyncGoogle } from "./sync";
export { transporteTauri } from "./transporte";

const porApp = new WeakMap<App, SyncGoogle>();

export function syncGoogleDe(app: App): SyncGoogle | null {
  return porApp.get(app) ?? null;
}

export function activarSyncGoogle(app: App, opciones: { transporte?: TransporteGoogle; esperaMs?: number } = {}): SyncGoogle {
  const sync = new SyncGoogle(app.tienda, app.fechas.zona, opciones.transporte ?? transporteTauri);
  porApp.set(app, sync);
  app.alMontar(() => sync.iniciar({ esperaMs: opciones.esperaMs }));
  return sync;
}
