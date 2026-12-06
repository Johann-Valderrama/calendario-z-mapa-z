import type { DateKit } from "../fechas";
import { NOMBRE_APP } from "../marca";
import { GDate } from "../fechas";
import type { Preferencias, TodoTask } from "../modelo";
import { conTipoLimpio, cuerpoFechas } from "../escritura-google";
import { encId, MARCA_ESPEJO, type ClienteGCal, type GEvent } from "../sync-google";

export const DESCRIPCION_ESPEJO =
  `Espejo de Todoist — la tarea vive en Todoist (${NOMBRE_APP} la proyecta; completa allá y este evento se borra solo).`;
export const COLOR_ESPEJO = "3";
const DURACION_POR_DEFECTO = 30;

export interface OpcionesEspejo {
  fechas: Pick<DateKit, "zona" | "addDays">;
  preferencias: { readonly actual: Pick<Preferencias, "mirrorCalendar">; cambiar(p: Partial<Preferencias>): Promise<void> };
}

const ignorar = (p: Promise<unknown>) => p.then(() => undefined, () => undefined);

export class TaskMirror {
  static readonly marker = MARCA_ESPEJO;
  private _calendarId: string | null;
  private fila: Promise<unknown> = Promise.resolve();

  constructor(private o: OpcionesEspejo) {
    this._calendarId = o.preferencias.actual.mirrorCalendar;
  }

  get calendarId(): string | null { return this._calendarId; }

  private async ensure(c: ClienteGCal): Promise<string> {
    if (this._calendarId !== null) return this._calendarId;
    const list = await c.calendarList();
    const found = list.find((it) => (it.summary ?? "") === TaskMirror.marker);
    let id: string;
    if (found) id = found.id;
    else {
      id = await this.createCalendar(c);
      await ignorar(c.pedir(`users/me/calendarList/${encId(id)}`, { metodo: "PATCH", json: { colorId: COLOR_ESPEJO } }));
    }
    this._calendarId = id;
    void this.o.preferencias.cambiar({ mirrorCalendar: id });
    return id;
  }

  private async createCalendar(c: ClienteGCal): Promise<string> {
    const texto = await c.pedir("calendars", { metodo: "POST", json: { summary: TaskMirror.marker } });
    let v: unknown;
    try { v = JSON.parse(texto); } catch { throw new Error("respuesta de Google no es JSON (calendars)"); }
    const id = (v as { id?: unknown } | null)?.id;
    if (typeof id !== "string") throw new Error("respuesta de Google no decodifica: calendars.id");
    return id;
  }

  desiredBody(t: TodoTask, due: Date): Record<string, unknown> {
    const fin = t.hasTime
      ? new Date(due.getTime() + (t.durationMin ?? DURACION_POR_DEFECTO) * 60_000)
      : this.o.fechas.addDays(due, 1);
    return {
      summary: `○ ${t.content}`,
      description: DESCRIPCION_ESPEJO,
      extendedProperties: { private: { todoistId: t.id } },
      ...cuerpoFechas(this.o.fechas, due, fin, !t.hasTime),
    };
  }

  reconcile(c: ClienteGCal, tasks: readonly TodoTask[], from: Date, to: Date): Promise<string | null> {
    const turno = this.fila.then(() => this.reconciliar(c, tasks, from, to));
    this.fila = turno;
    return turno;
  }

  private async reconciliar(c: ClienteGCal, tasks: readonly TodoTask[], from: Date, to: Date): Promise<string | null> {
    try {
      const calId = await this.ensure(c);
      const { events } = await c.windowEvents(calId, from, to);
      const mirrorByTask = new Map<string, GEvent>();
      for (const g of events) {
        const tid = g.extendedProperties?.private?.todoistId;
        if (tid !== undefined && g.status !== "cancelled") mirrorByTask.set(tid, g);
      }
      const ruta = `calendars/${encId(calId)}/events`;
      const keep = new Set<string>();
      for (const t of tasks) {
        if (t.pendingDone) continue;
        const due = t.due;
        if (!due || due < from || due > to) continue;
        keep.add(t.id);
        const body = this.desiredBody(t, due);
        const existing = mirrorByTask.get(t.id);
        if (existing) {
          const s = existing.start?.dateTime ?? existing.start?.date;
          const existingStart = s === undefined ? null : GDate.parse(s, this.o.fechas.zona);
          const existingHasTime = existing.start?.dateTime !== undefined;
          const drift = existingStart ? Math.abs(existingStart.getTime() - due.getTime()) > 60_000 : true;
          if (existing.summary !== `○ ${t.content}` || drift || existingHasTime !== t.hasTime) {
            await ignorar(c.pedir(`${ruta}/${encId(existing.id)}`, { metodo: "PATCH", json: existingHasTime !== t.hasTime ? conTipoLimpio(body, !t.hasTime) : body }));
          }
        } else {
          await ignorar(c.pedir(ruta, { metodo: "POST", json: body }));
        }
      }
      for (const [tid, g] of mirrorByTask) {
        if (!keep.has(tid)) await ignorar(c.pedir(`${ruta}/${encId(g.id)}`, { metodo: "DELETE" }));
      }
      return calId;
    } catch {
      return null;
    }
  }
}
