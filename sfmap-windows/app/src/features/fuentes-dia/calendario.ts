import { GDate, type CalEvent, type CalendarInfo, type DateKit } from "../dia";
import type { EventoGoogle, Lectura, Servicio } from "./tipos";

export function aCalEvent(g: EventoGoogle, calendarId: string, accountId: string, kit: DateKit): CalEvent | null {
  if (g.status === "cancelled") return null;
  const crudoInicio = g.start?.dateTime ?? g.start?.date;
  const inicio = crudoInicio == null ? null : GDate.parse(crudoInicio, kit.zona);
  if (!inicio) return null;
  const crudoFin = g.end?.dateTime ?? g.end?.date;
  const fin = (crudoFin == null ? null : GDate.parse(crudoFin, kit.zona)) ?? new Date(inicio.getTime() + 3_600_000);
  return {
    id: g.id,
    calendarId,
    accountId,
    summary: g.summary ?? "(sin título)",
    start: inicio,
    end: fin.getTime() > inicio.getTime() ? fin : inicio,
    isAllDay: g.start?.date != null,
    status: g.status ?? "confirmed",
    recurringEventId: g.recurringEventId ?? undefined,
    etag: g.etag ?? undefined,
    notes: g.description ?? undefined,
    location: g.location ?? undefined,
    updated: g.updated != null ? (GDate.parse(g.updated, kit.zona) ?? undefined) : undefined,
    pending: false,
  };
}

export interface LecturaCalendario {
  lectura: Lectura<CalEvent[]>;
  calendarios: CalendarInfo[];
}

export async function leerEventos(srv: Servicio, kit: DateKit, ahora: () => Date, desde: Date, hasta: Date): Promise<LecturaCalendario> {
  let crudo;
  try {
    crudo = await srv.calendario(GDate.format(desde), GDate.format(hasta));
  } catch (e) {
    return { lectura: { fallo: String(e) }, calendarios: [] };
  }
  const calendarios: CalendarInfo[] = crudo.calendarios.map((c) => ({
    id: c.id,
    accountId: c.cuenta,
    summary: c.resumen,
    bgColorHex: c.colorFondo,
    fgColorHex: c.colorTexto,
    accessRole: c.rol,
    isPrimary: c.primario,
  }));
  const fallo = crudo.fallo ?? undefined;
  if (crudo.valor === null) return { lectura: { fallo }, calendarios };
  const eventos = crudo.valor
    .map((x) => aCalEvent(x.evento, x.calendarioId, x.cuenta, kit))
    .filter((e): e is CalEvent => e !== null)
    .sort((a, b) => (a.start.getTime() !== b.start.getTime() ? a.start.getTime() - b.start.getTime() : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { lectura: { valor: eventos, alDia: ahora(), fallo }, calendarios };
}
