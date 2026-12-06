import type { RemotoEventos } from "../app";
import type { DateKit } from "../fechas";
import type { CalEvent } from "../modelo";
import { decodificarEvento, encId, SFError, toCalEvent, type ClienteGCal, type GEvent } from "../sync-google";
import { cuerpoInsertar, cuerpoParchar } from "./cuerpos";

export const YA_NO_EXISTE = "el evento ya no existe en Google";

export interface OpcionesRemotoGoogle {
  cliente(accountId: string): ClienteGCal | null;
  fechas: Pick<DateKit, "zona" | "addDays">;
}

function sinCliente(accountId: string): never {
  throw new Error(`sin token para ${accountId}`);
}

function evento(texto: string, ruta: string): GEvent {
  let v: unknown;
  try {
    v = JSON.parse(texto);
  } catch {
    throw new Error(`respuesta de Google no es JSON (${ruta})`);
  }
  return decodificarEvento(v);
}

type ClaseFallo = ReturnType<NonNullable<RemotoEventos["clasificar"]>>;

const LIMITE = /rateLimitExceeded|userRateLimitExceeded|quotaExceeded/;

export function clasificarGoogle(e: unknown): ClaseFallo {
  if (e instanceof SFError) {
    if (e.tipo === "gone") return "no-existe";
    if (e.tipo !== "http" || e.codigo === null) return "rechazado";
    if (e.codigo === 429 || (e.codigo === 403 && LIMITE.test(e.descripcion))) return { limiteS: 30 };
    if (e.codigo === 404) return "no-existe";
    return e.codigo >= 500 ? "incierto" : "rechazado";
  }
  const m = e instanceof Error ? e.message : String(e);
  if (m === YA_NO_EXISTE) return "no-existe";
  if (m.startsWith("sin token para ")) return "rechazado";
  return "incierto";
}

export function crearRemotoGoogle(o: OpcionesRemotoGoogle): RemotoEventos {
  const de = (accountId: string) => o.cliente(accountId) ?? sinCliente(accountId);
  const aCal = (g: GEvent, calendarId: string, accountId: string): CalEvent | null => toCalEvent(g, calendarId, accountId, o.fechas.zona);
  return {
    tieneCliente: (accountId) => o.cliente(accountId) !== null,
    clasificar: clasificarGoogle,

    async insertar(p) {
      const ruta = `calendars/${encId(p.calendarId)}/events`;
      let texto: string;
      try {
        texto = await de(p.accountId).pedir(ruta, { metodo: "POST", json: cuerpoInsertar(o.fechas, p) });
      } catch (e) {
        if (!(p.id && e instanceof SFError && e.codigo === 409)) throw e;
        const rutaId = `${ruta}/${encId(p.id)}`;
        return aCal(evento(await de(p.accountId).pedir(rutaId), rutaId), p.calendarId, p.accountId);
      }
      return aCal(evento(texto, ruta), p.calendarId, p.accountId);
    },

    async parchar(p: Parameters<RemotoEventos["parchar"]>[0] & { eraTodoElDia?: boolean }) {
      const ruta = `calendars/${encId(p.calendarId)}/events/${encId(p.eventId)}`;
      const texto = await de(p.accountId).pedir(ruta, { metodo: "PATCH", json: cuerpoParchar(o.fechas, p) });
      const g = evento(texto, ruta);
      if (g.status === "cancelled") throw new Error(YA_NO_EXISTE);
      return aCal(g, p.calendarId, p.accountId);
    },

    async moverCalendario(p) {
      const ruta = `calendars/${encId(p.calendarId)}/events/${encId(p.eventId)}/move`;
      evento(await de(p.accountId).pedir(ruta, { metodo: "POST", query: { destination: p.destino } }), ruta);
    },

    async borrar(p) {
      try {
        await de(p.accountId).pedir(`calendars/${encId(p.calendarId)}/events/${encId(p.eventId)}`, { metodo: "DELETE" });
      } catch (e) {
        if (e instanceof SFError && e.tipo === "gone") throw new Error(YA_NO_EXISTE);
        throw e;
      }
    },
  };
}
