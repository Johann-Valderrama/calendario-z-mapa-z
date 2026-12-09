import type { CalEvent } from "../modelo";
import { ahora } from "./reloj";
import type { Tienda } from "./tienda";

export interface NuevoEvento {
  calendarId: string;
  title: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
  description?: string;
  location?: string;
  recurrence?: string[];
  attendees?: string[];
}

export interface CambiosEvento {
  title: string;
  start: Date;
  end: Date;
  calendarId: string;
  description?: string;
  location?: string;
  isAllDay?: boolean;
}

export type ResultadoEscritura =
  | { resultado: "confirmado"; evento: CalEvent | null; yaBorrado?: boolean }
  | { resultado: "rechazado"; mensaje: string; reintentarEnS?: number }
  | { resultado: "incierto"; idPrevisto: string | null; mensaje: string }
  | { resultado: "omitido" };

export type ClaseFallo = "rechazado" | "incierto" | "no-existe" | { limiteS: number };

export interface OpcionesLlamada {
  mantenerSiIncierto?: boolean;
}

export interface ProveedorConResultado {
  crearEvento(p: NuevoEvento & { id?: string }): Promise<ResultadoEscritura>;
  moverEvento(event: CalEvent, newStart: Date, newEnd: Date, o?: OpcionesLlamada): Promise<ResultadoEscritura>;
  actualizarEvento(event: CalEvent, cambios: CambiosEvento, o?: OpcionesLlamada): Promise<ResultadoEscritura>;
  borrarEvento(event: CalEvent, o?: OpcionesLlamada): Promise<ResultadoEscritura>;
}

export interface ProveedorEscrituras {
  crearEvento(p: NuevoEvento): Promise<void>;
  moverEvento(event: CalEvent, newStart: Date, newEnd: Date): Promise<void>;
  actualizarEvento(event: CalEvent, cambios: CambiosEvento): Promise<void>;
  borrarEvento(event: CalEvent): Promise<void>;
  conResultado?: ProveedorConResultado;
}

export interface RemotoEventos {
  tieneCliente(accountId: string): boolean;
  insertar(p: {
    calendarId: string; accountId: string; summary: string; start: Date; end: Date; isAllDay: boolean;
    description?: string; location?: string; recurrence?: string[]; attendees?: string[]; id?: string;
  }): Promise<CalEvent | null>;
  parchar(p: {
    calendarId: string; accountId: string; eventId: string; start: Date; end: Date; isAllDay: boolean;
    summary?: string; description?: string; location?: string; eraTodoElDia?: boolean;
  }): Promise<CalEvent | null>;
  moverCalendario(p: { calendarId: string; accountId: string; eventId: string; destino: string }): Promise<void>;
  borrar(p: { calendarId: string; accountId: string; eventId: string }): Promise<void>;
  clasificar?(e: unknown): ClaseFallo;
}

export interface OpcionesOptimista {
  recordarCalendario?(calendarId: string): void;
  pedirSync?(): void;
  alTerminar?(): void | Promise<void>;
}

const texto = (e: unknown) => (e instanceof Error ? e.message : String(e));

const OMITIDO: ResultadoEscritura = { resultado: "omitido" };

export function crearProveedorOptimista(tienda: Tienda, remoto: RemotoEventos, op: OpcionesOptimista = {}): ProveedorEscrituras {
  const terminar = async () => {
    await op.alTerminar?.();
  };
  const clase = (e: unknown): ClaseFallo => remoto.clasificar?.(e) ?? "rechazado";
  const fallo = (c: ClaseFallo, e: unknown, idPrevisto: string | null): ResultadoEscritura =>
    c === "incierto" ? { resultado: "incierto", idPrevisto, mensaje: texto(e) }
      : typeof c === "object" ? { resultado: "rechazado", mensaje: texto(e), reintentarEnS: c.limiteS }
        : { resultado: "rechazado", mensaje: texto(e) };
  const sinConfirmar = (event: CalEvent, accion: string): ResultadoEscritura => {
    tienda.showBanner(`"${event.summary}" aún no se confirma en Google; podrás ${accion} cuando se sincronice`);
    return OMITIDO;
  };
  const r: ProveedorConResultado = {
    async crearEvento(p) {
      const cal = tienda.calendar(p.calendarId);
      if (!cal || !remoto.tieneCliente(cal.accountId)) return OMITIDO;
      const description = p.description ?? "", location = p.location ?? "";
      const draft: CalEvent = {
        id: p.id ?? `tmp-${crypto.randomUUID().toUpperCase()}`, calendarId: p.calendarId, accountId: cal.accountId,
        summary: p.title === "" ? "(sin título)" : p.title, start: p.start, end: p.end, isAllDay: p.isAllDay,
        status: "confirmed", pending: true,
      };
      if (description) draft.notes = description;
      if (location) draft.location = location;
      tienda.upsertLocal(draft);
      op.recordarCalendario?.(p.calendarId);
      let res: ResultadoEscritura;
      try {
        const real = await remoto.insertar({
          calendarId: p.calendarId, accountId: cal.accountId, summary: draft.summary, start: p.start, end: p.end,
          isAllDay: p.isAllDay,
          ...(description ? { description } : {}), ...(location ? { location } : {}),
          ...(p.recurrence?.length ? { recurrence: p.recurrence } : {}),
          ...(p.attendees?.length ? { attendees: p.attendees } : {}),
          ...(p.id ? { id: p.id } : {}),
        });
        tienda.removeLocal(draft);
        if (real) tienda.upsertLocal(real);
        if (p.recurrence?.length) op.pedirSync?.();
        res = { resultado: "confirmado", evento: real };
      } catch (e) {
        const c = clase(e);
        res = fallo(c, e, p.id ?? null);
        if (!(c === "incierto" && p.id)) {
          tienda.removeLocal(draft);
          tienda.showBanner(`No se pudo crear "${draft.summary}": ${texto(e)}`);
        }
      }
      await terminar();
      return res;
    },

    async moverEvento(event, newStart, newEnd, o = {}) {
      if (!remoto.tieneCliente(event.accountId)) return OMITIDO;
      if (event.pending) return sinConfirmar(event, "moverlo");
      const original = event;
      const moved: CalEvent = { ...event, start: newStart, end: newEnd, pending: true };
      tienda.upsertLocal(moved);
      let res: ResultadoEscritura;
      try {
        const real = await remoto.parchar({
          calendarId: event.calendarId, accountId: event.accountId, eventId: event.id,
          start: newStart, end: newEnd, isAllDay: event.isAllDay,
        });
        tienda.removeLocal(moved);
        if (real) tienda.upsertLocal(real);
        res = { resultado: "confirmado", evento: real };
      } catch (e) {
        const c = clase(e);
        res = fallo(c, e, event.id);
        if (!(c === "incierto" && o.mantenerSiIncierto)) {
          tienda.upsertLocal(original);
          tienda.showBanner(`Google rechazó mover "${event.summary}": ${texto(e)}`);
        }
      }
      await terminar();
      return res;
    },

    async actualizarEvento(event, c, o = {}) {
      if (!remoto.tieneCliente(event.accountId)) return OMITIDO;
      if (event.pending) return sinConfirmar(event, "editarlo");
      const original = event;
      const cambiaCal = c.calendarId !== event.calendarId;
      const todoElDia = c.isAllDay ?? event.isAllDay;
      const updated: CalEvent = { ...event, summary: c.title, start: c.start, end: c.end, isAllDay: todoElDia, pending: true };
      if (c.description !== undefined) updated.notes = c.description === "" ? undefined : c.description;
      if (c.location !== undefined) updated.location = c.location === "" ? undefined : c.location;
      tienda.removeLocal(original);
      updated.calendarId = cambiaCal ? c.calendarId : event.calendarId;
      tienda.upsertLocal(updated);
      let res: ResultadoEscritura;
      try {
        let actual = event.calendarId;
        if (cambiaCal) {
          await remoto.moverCalendario({ calendarId: event.calendarId, accountId: event.accountId, eventId: event.id, destino: c.calendarId });
          actual = c.calendarId;
        }
        const real = await remoto.parchar({
          calendarId: actual, accountId: event.accountId, eventId: event.id, start: c.start, end: c.end,
          isAllDay: todoElDia, summary: c.title,
          ...(todoElDia !== event.isAllDay ? { eraTodoElDia: event.isAllDay } : {}),
          ...(c.description !== undefined ? { description: c.description } : {}),
          ...(c.location !== undefined ? { location: c.location } : {}),
        });
        tienda.removeLocal(updated);
        if (real) tienda.upsertLocal(real);
        res = { resultado: "confirmado", evento: real };
      } catch (e) {
        const k = clase(e);
        res = fallo(k, e, event.id);
        if (!(k === "incierto" && o.mantenerSiIncierto)) {
          tienda.removeLocal(updated);
          tienda.upsertLocal(original);
          tienda.showBanner(`Google rechazó el cambio en "${c.title}": ${texto(e)}`);
        }
      }
      await terminar();
      return res;
    },

    async borrarEvento(event, o = {}) {
      if (!remoto.tieneCliente(event.accountId)) return OMITIDO;
      const original = event;
      const eliminado = `"${event.summary}" eliminado`;
      tienda.removeLocal(event);
      if (event.pending && event.id.startsWith("tmp-")) {
        tienda.showBanner(eliminado);
        await terminar();
        return { resultado: "confirmado", evento: null };
      }
      let res: ResultadoEscritura;
      try {
        await remoto.borrar({ calendarId: event.calendarId, accountId: event.accountId, eventId: event.id });
        tienda.showBanner(eliminado);
        res = { resultado: "confirmado", evento: null };
      } catch (e) {
        const k = clase(e);
        if (k === "no-existe" && (o.mantenerSiIncierto || event.pending)) {
          if (event.pending) tienda.showBanner(eliminado);
          res = { resultado: "confirmado", evento: null, yaBorrado: true };
        } else {
          res = fallo(k, e, event.id);
          if (k === "incierto" && event.pending && !o.mantenerSiIncierto) {
            tienda.showBanner(eliminado);
          } else if (!(k === "incierto" && o.mantenerSiIncierto)) {
            tienda.upsertLocal(original);
            tienda.showBanner(`Google rechazó eliminar "${event.summary}": ${texto(e)}`);
          }
        }
      }
      await terminar();
      return res;
    },
  };
  return {
    crearEvento: async (p) => void (await r.crearEvento(p)),
    moverEvento: async (e, s, f) => void (await r.moverEvento(e, s, f)),
    actualizarEvento: async (e, c) => void (await r.actualizarEvento(e, c)),
    borrarEvento: async (e) => void (await r.borrarEvento(e)),
    conResultado: r,
  };
}

export type OperacionRemota = "insertar" | "parchar" | "moverCalendario" | "borrar";

export interface OpcionesRemotoLocal {
  fallar?(op: OperacionRemota): string | null;
}

export function crearRemotoLocal(tienda: Tienda, o: OpcionesRemotoLocal = {}): RemotoEventos {
  const quizaFalla = async (op: OperacionRemota) => {
    const err = o.fallar?.(op);
    if (err != null) throw new Error(err);
  };
  return {
    tieneCliente: () => true,
    async insertar(p) {
      await quizaFalla("insertar");
      const e: CalEvent = {
        id: p.id ?? `local-${crypto.randomUUID()}`, calendarId: p.calendarId, accountId: p.accountId, summary: p.summary,
        start: p.start, end: p.end, isAllDay: p.isAllDay, status: "confirmed", updated: ahora(), pending: false,
      };
      if (p.description) e.notes = p.description;
      if (p.location) e.location = p.location;
      return e;
    },
    async parchar(p) {
      await quizaFalla("parchar");
      const previo = tienda.event(p.eventId);
      if (!previo) throw new Error(`HTTP 404: el evento ${p.eventId} no existe en la caché local`);
      const e: CalEvent = { ...previo, calendarId: p.calendarId, start: p.start, end: p.end, updated: ahora(), pending: false };
      if (p.summary !== undefined) e.summary = p.summary;
      if (p.description !== undefined) e.notes = p.description === "" ? undefined : p.description;
      if (p.location !== undefined) e.location = p.location === "" ? undefined : p.location;
      return e;
    },
    async moverCalendario() {
      await quizaFalla("moverCalendario");
    },
    async borrar() {
      await quizaFalla("borrar");
    },
  };
}
