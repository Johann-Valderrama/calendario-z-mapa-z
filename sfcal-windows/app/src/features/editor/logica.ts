import { canWrite, isObjetivo, type CalendarInfo, type CalEvent } from "../modelo";
import type { DateKit } from "../fechas";
import type { CambiosEvento, NuevoEvento } from "../app";

const MIN_MS = 60_000;
export const MIN_GUARDAR_MS = 15 * MIN_MS;
export const MIN_SELECTOR_MS = 5 * MIN_MS;

export type IdRecurrencia = "nunca" | "diario" | "semanal" | "lunAVie" | "mensual";

export interface Recurrencia {
  id: IdRecurrencia;
  etiqueta: string;
  regla: string | null;
}

export const RECURRENCIAS: readonly Recurrencia[] = [
  { id: "nunca", etiqueta: "No se repite", regla: null },
  { id: "diario", etiqueta: "Todos los días", regla: "RRULE:FREQ=DAILY" },
  { id: "semanal", etiqueta: "Semanal (este día)", regla: "RRULE:FREQ=WEEKLY" },
  { id: "lunAVie", etiqueta: "Lun a vie", regla: "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  { id: "mensual", etiqueta: "Mensual (mismo día)", regla: "RRULE:FREQ=MONTHLY" },
];

export function recurrencia(id: IdRecurrencia): Recurrencia {
  return RECURRENCIAS.find((r) => r.id === id) as Recurrencia;
}

export interface DatosFormulario {
  title: string;
  descripcion: string;
  lugar: string;
  invitados: string;
  recurrencia: IdRecurrencia;
  allDay: boolean;
  start: Date;
  end: Date;
  calendarId: string;
}

export function listaInvitados(texto: string): string[] {
  return texto
    .split(",")
    .map((s) => s.replace(/^[ \t]+|[ \t]+$/g, ""))
    .filter((s) => s.includes("@"));
}

export function resumenDelPie(nombreCalendario: string | null, rec: IdRecurrencia, invitados: string): string {
  const partes: string[] = [nombreCalendario ?? "…"];
  if (rec !== "nunca") partes.push(recurrencia(rec).etiqueta.toLowerCase());
  const n = listaInvitados(invitados).length;
  if (n > 0) partes.push(`${n} invitado${n === 1 ? "" : "s"}`);
  partes.push("→ Google/Apple");
  return partes.join(" · ");
}

export function opcionesDeCalendario(calendarios: readonly CalendarInfo[], evento: CalEvent | null): CalendarInfo[] {
  return calendarios.filter((c) => {
    if (!canWrite(c) || isObjetivo(c)) return false;
    return evento === null || c.accountId === evento.accountId;
  });
}

const MAX = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);
const masMin = (d: Date, ms: number) => new Date(d.getTime() + ms);

export function armarCreacion(f: DatosFormulario): NuevoEvento {
  const titulo = recortar(f.title);
  const regla = recurrencia(f.recurrencia).regla;
  return {
    calendarId: f.calendarId,
    title: titulo === "" ? "Nuevo evento" : titulo,
    start: f.start,
    end: f.allDay ? f.start : MAX(f.end, masMin(f.start, MIN_GUARDAR_MS)),
    isAllDay: f.allDay,
    description: f.descripcion,
    location: f.lugar,
    recurrence: regla === null ? [] : [regla],
    attendees: listaInvitados(f.invitados),
  };
}

export function armarEdicion(e: CalEvent, f: DatosFormulario): CambiosEvento {
  const titulo = recortar(f.title);
  return {
    title: titulo === "" ? e.summary : titulo,
    start: f.start,
    end: e.isAllDay ? f.end : MAX(f.end, masMin(f.start, MIN_GUARDAR_MS)),
    calendarId: f.calendarId,
    description: f.descripcion,
    location: f.lugar,
  };
}

export function recortar(s: string): string {
  return s.replace(/^[\p{Zs}\t]+|[\p{Zs}\t]+$/gu, "");
}

export function acotarFin(start: Date, fin: Date): Date {
  return MAX(fin, masMin(start, MIN_SELECTOR_MS));
}


export interface Caja {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type LadoPopover = "derecha" | "izquierda" | "abajo" | "arriba";

export interface Colocacion {
  x: number;
  y: number;
  lado: LadoPopover;
  flecha: number;
}

export const SEPARACION_POPOVER = 9;
const MARGEN = 8;
const ESQUINA = 14;

export function colocarPopover(a: Caja, w: number, h: number, vw: number, vh: number, preferido: "derecha" | "abajo"): Colocacion {
  const acotar = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  if (preferido === "derecha") {
    let x = a.left + a.width + SEPARACION_POPOVER;
    let lado: LadoPopover = "derecha";
    if (x + w + MARGEN > vw && a.left - SEPARACION_POPOVER - w >= MARGEN) {
      x = a.left - SEPARACION_POPOVER - w;
      lado = "izquierda";
    }
    const centro = a.top + a.height / 2;
    const y = acotar(centro - h / 2, MARGEN, vh - h - MARGEN);
    return { x: acotar(x, MARGEN, vw - w - MARGEN), y, lado, flecha: acotar(centro - y, ESQUINA, h - ESQUINA) };
  }
  let y = a.top + a.height + SEPARACION_POPOVER;
  let lado: LadoPopover = "abajo";
  if (y + h + MARGEN > vh && a.top - SEPARACION_POPOVER - h >= MARGEN) {
    y = a.top - SEPARACION_POPOVER - h;
    lado = "arriba";
  }
  const centro = a.left + a.width / 2;
  const x = acotar(centro - w / 2, MARGEN, vw - w - MARGEN);
  return { x, y: acotar(y, MARGEN, vh - h - MARGEN), lado, flecha: acotar(centro - x, ESQUINA, w - ESQUINA) };
}
