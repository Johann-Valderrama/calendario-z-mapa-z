import { GDate } from "../fechas";
import type { CalEvent } from "../modelo";

export interface GCalendarListItem {
  id: string;
  summary?: string;
  summaryOverride?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  accessRole?: string;
  primary?: boolean;
  hidden?: boolean;
}

export interface GEventTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface GEvent {
  id: string;
  etag?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: GEventTime;
  end?: GEventTime;
  recurringEventId?: string;
  updated?: string;
  extendedProperties?: { private?: Record<string, string> };
}

export interface GEventsPage {
  items?: GEvent[];
  nextPageToken?: string;
  nextSyncToken?: string;
}

export class ErrorDecodificar extends Error {
  constructor(donde: string) {
    super(`respuesta de Google no decodifica: ${donde}`);
    this.name = "ErrorDecodificar";
  }
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function texto(o: Obj, k: string, donde: string): string | undefined {
  const v = o[k];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new ErrorDecodificar(`${donde}.${k}`);
  return v;
}
function booleano(o: Obj, k: string, donde: string): boolean | undefined {
  const v = o[k];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "boolean") throw new ErrorDecodificar(`${donde}.${k}`);
  return v;
}
function lista<T>(o: Obj, k: string, donde: string, f: (v: unknown, d: string) => T): T[] | undefined {
  const v = o[k];
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) throw new ErrorDecodificar(`${donde}.${k}`);
  return v.map((x, i) => f(x, `${donde}.${k}[${i}]`));
}
function id(o: Obj, donde: string): string {
  if (typeof o.id !== "string") throw new ErrorDecodificar(`${donde}.id`);
  return o.id;
}
const sinVacios = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function hora(v: unknown, donde: string): GEventTime | undefined {
  if (v === undefined || v === null) return undefined;
  if (!esObj(v)) throw new ErrorDecodificar(donde);
  return sinVacios({ date: texto(v, "date", donde), dateTime: texto(v, "dateTime", donde), timeZone: texto(v, "timeZone", donde) });
}

export function decodificarEvento(v: unknown, donde = "evento"): GEvent {
  if (!esObj(v)) throw new ErrorDecodificar(donde);
  let extendedProperties: GEvent["extendedProperties"];
  const ep = v.extendedProperties;
  if (ep !== undefined && ep !== null) {
    if (!esObj(ep)) throw new ErrorDecodificar(`${donde}.extendedProperties`);
    const p = ep.private;
    if (p !== undefined && p !== null) {
      if (!esObj(p) || Object.values(p).some((x) => typeof x !== "string")) throw new ErrorDecodificar(`${donde}.extendedProperties.private`);
      extendedProperties = { private: p as Record<string, string> };
    } else extendedProperties = {};
  }
  return sinVacios({
    id: id(v, donde),
    etag: texto(v, "etag", donde),
    status: texto(v, "status", donde),
    summary: texto(v, "summary", donde),
    description: texto(v, "description", donde),
    location: texto(v, "location", donde),
    start: hora(v.start, `${donde}.start`),
    end: hora(v.end, `${donde}.end`),
    recurringEventId: texto(v, "recurringEventId", donde),
    updated: texto(v, "updated", donde),
    extendedProperties,
  });
}

export function decodificarPagina(v: unknown): GEventsPage {
  if (!esObj(v)) throw new ErrorDecodificar("página");
  return sinVacios({
    items: lista(v, "items", "página", decodificarEvento),
    nextPageToken: texto(v, "nextPageToken", "página"),
    nextSyncToken: texto(v, "nextSyncToken", "página"),
  });
}

export function decodificarListaCalendarios(v: unknown): GCalendarListItem[] {
  if (!esObj(v)) throw new ErrorDecodificar("calendarList");
  return (
    lista(v, "items", "calendarList", (x, d) => {
      if (!esObj(x)) throw new ErrorDecodificar(d);
      return sinVacios({
        id: id(x, d),
        summary: texto(x, "summary", d),
        summaryOverride: texto(x, "summaryOverride", d),
        backgroundColor: texto(x, "backgroundColor", d),
        foregroundColor: texto(x, "foregroundColor", d),
        accessRole: texto(x, "accessRole", d),
        primary: booleano(x, "primary", d),
        hidden: booleano(x, "hidden", d),
      });
    }) ?? []
  );
}

export function ordenEventos(a: CalEvent, b: CalEvent): number {
  const d = a.start.getTime() - b.start.getTime();
  return d !== 0 ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function toCalEvent(g: GEvent, calendarId: string, accountId: string, zona: string): CalEvent | null {
  if (g.status === "cancelled") return null;
  const allDay = g.start?.date != null;
  const ini = g.start?.dateTime ?? g.start?.date;
  const s = ini != null ? GDate.parse(ini, zona) : null;
  if (!s) return null;
  const fin = g.end?.dateTime ?? g.end?.date;
  const e = (fin != null ? GDate.parse(fin, zona) : null) ?? new Date(s.getTime() + 3600_000);
  const ev: CalEvent = {
    id: g.id, calendarId, accountId,
    summary: g.summary ?? "(sin título)",
    start: s,
    end: e.getTime() >= s.getTime() ? e : new Date(s.getTime()),
    isAllDay: allDay,
    status: g.status ?? "confirmed",
    pending: false,
  };
  if (g.recurringEventId != null) ev.recurringEventId = g.recurringEventId;
  if (g.etag != null) ev.etag = g.etag;
  if (g.description != null) ev.notes = g.description;
  if (g.location != null) ev.location = g.location;
  const upd = g.updated != null ? GDate.parse(g.updated, zona) : null;
  if (upd) ev.updated = upd;
  return ev;
}

export function aplicarDelta(current: readonly CalEvent[], delta: readonly GEvent[], calendarId: string, accountId: string, zona: string): CalEvent[] {
  const porId = new Map<string, CalEvent>();
  for (const e of current) porId.set(e.id, e);
  for (const g of delta) {
    if (g.status === "cancelled") porId.delete(g.id);
    else {
      const e = toCalEvent(g, calendarId, accountId, zona);
      if (e) porId.set(e.id, e);
    }
  }
  return [...porId.values()].sort(ordenEventos);
}
