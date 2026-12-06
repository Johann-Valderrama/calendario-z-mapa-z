import { a2001, desde2001 } from "./fechas2001";
import type { CalEvent, CalendarInfo, EstadoCache, Extra } from "./tipos";

export interface CalendarioCache {
  id: string;
  accountId: string;
  summary: string;
  bgColorHex: string;
  fgColorHex: string;
  accessRole: string;
  isPrimary: boolean;
  [otro: string]: unknown;
}

export interface EventoCache {
  id: string;
  calendarId: string;
  accountId: string;
  summary: string;
  start: number;
  end: number;
  isAllDay: boolean;
  status: string;
  pending: boolean;
  recurringEventId?: string;
  etag?: string;
  notes?: string;
  location?: string;
  updated?: number;
  [otro: string]: unknown;
}

export interface EstadoCacheJson {
  calendars: CalendarioCache[];
  events: Record<string, EventoCache[]>;
  syncTokens: Record<string, string>;
  hiddenCalendarIds: string[];
  savedAt: number;
  [otro: string]: unknown;
}

const CLAVES_CAL = ["id", "accountId", "summary", "bgColorHex", "fgColorHex", "accessRole", "isPrimary"];
const OPCIONALES_TEXTO = ["recurringEventId", "etag", "notes", "location"] as const;
const CLAVES_EV = ["id", "calendarId", "accountId", "summary", "start", "end", "isAllDay", "status", "pending",
  ...OPCIONALES_TEXTO, "updated"];
const CLAVES_RAIZ = ["calendars", "events", "syncTokens", "hiddenCalendarIds", "savedAt"];

function separar(o: Record<string, unknown>, conocidas: string[]): Extra | undefined {
  const extra: Extra = {};
  for (const k of Object.keys(o)) if (!conocidas.includes(k)) extra[k] = o[k];
  return Object.keys(extra).length ? extra : undefined;
}

export function desdeCalendario(w: CalendarioCache): CalendarInfo {
  const c: CalendarInfo = {
    id: w.id, accountId: w.accountId, summary: w.summary, bgColorHex: w.bgColorHex, fgColorHex: w.fgColorHex,
    accessRole: w.accessRole, isPrimary: w.isPrimary,
  };
  const extra = separar(w, CLAVES_CAL);
  if (extra) c.extra = extra;
  return c;
}

export function aCalendario(c: CalendarInfo): CalendarioCache {
  return {
    ...c.extra,
    id: c.id, accountId: c.accountId, summary: c.summary, bgColorHex: c.bgColorHex, fgColorHex: c.fgColorHex,
    accessRole: c.accessRole, isPrimary: c.isPrimary,
  };
}

export function desdeEvento(w: EventoCache): CalEvent {
  const e: CalEvent = {
    id: w.id, calendarId: w.calendarId, accountId: w.accountId, summary: w.summary,
    start: desde2001(w.start), end: desde2001(w.end), isAllDay: w.isAllDay, status: w.status, pending: w.pending,
  };
  for (const k of OPCIONALES_TEXTO) if (w[k] != null) e[k] = w[k];
  if (w.updated != null) e.updated = desde2001(w.updated);
  const extra = separar(w, CLAVES_EV);
  if (extra) e.extra = extra;
  return e;
}

export function aEvento(e: CalEvent): EventoCache {
  const w: EventoCache = {
    ...e.extra,
    id: e.id, calendarId: e.calendarId, accountId: e.accountId, summary: e.summary,
    start: a2001(e.start), end: a2001(e.end), isAllDay: e.isAllDay, status: e.status, pending: e.pending,
  };
  for (const k of OPCIONALES_TEXTO) if (e[k] !== undefined) w[k] = e[k];
  if (e.updated !== undefined) w.updated = a2001(e.updated);
  return w;
}

export function desdeCache(w: EstadoCacheJson): EstadoCache {
  const s: EstadoCache = {
    calendars: w.calendars.map(desdeCalendario),
    events: Object.fromEntries(Object.entries(w.events).map(([cal, l]) => [cal, l.map(desdeEvento)])),
    syncTokens: { ...w.syncTokens },
    hiddenCalendarIds: [...w.hiddenCalendarIds],
    savedAt: desde2001(w.savedAt),
  };
  const extra = separar(w, CLAVES_RAIZ);
  if (extra) s.extra = extra;
  return s;
}

export function aCache(s: EstadoCache): EstadoCacheJson {
  return {
    ...s.extra,
    calendars: s.calendars.map(aCalendario),
    events: Object.fromEntries(Object.entries(s.events).map(([cal, l]) => [cal, l.map(aEvento)])),
    syncTokens: { ...s.syncTokens },
    hiddenCalendarIds: [...s.hiddenCalendarIds],
    savedAt: a2001(s.savedAt),
  };
}
