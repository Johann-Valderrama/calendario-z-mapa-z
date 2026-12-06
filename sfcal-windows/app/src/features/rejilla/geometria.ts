import type { DateKit } from "../fechas";
import type { CalEvent, TodoTask } from "../modelo";
import { layout, type LayoutItem } from "../solapes";

export const GUTTER = 56;

export interface Horas {
  lo: number;
  hi: number;
}
export const HORAS_COMPLETAS: Horas = { lo: 0, hi: 24 };

export function anchoColumna(anchoTotal: number, dias: number): number {
  return Math.max(40, (anchoTotal - GUTTER) / dias);
}

export function cajaHorizontal(diaIdx: number, columna: number, columnas: number, anchoCol: number): { x: number; ancho: number; subAncho: number } {
  const subAncho = (anchoCol - 4) / columnas;
  return { x: GUTTER + diaIdx * anchoCol + 2 + columna * subAncho, ancho: subAncho - 2, subAncho };
}

export function cssHorizontal(diaIdx: number, columna: number, columnas: number): { left: string; width: string } {
  const sub = `((var(--rj-col) - 4px) / ${columnas})`;
  return { left: `calc(${GUTTER}px + ${diaIdx} * var(--rj-col) + 2px + ${columna} * ${sub})`, width: `max(20px, calc(${sub} - 2px))` };
}

export function cssVertical(inicioH: number, durH: number, dFin = 0): { top: string; height: string } {
  const alto = `max(20px, calc(${durH} * var(--rj-hh) - 1px))`;
  return { top: `calc(${inicioH} * var(--rj-hh))`, height: dFin ? `max(18px, calc(${alto} + ${dFin / 60} * var(--rj-hh)))` : alto };
}

export interface BloqueEvento {
  evento: CalEvent;
  inicioH: number;
  durH: number;
  y: number;
  alto: number;
  columna: number;
  columnas: number;
}

export interface BloqueTarea {
  tarea: TodoTask;
  inicioH: number;
  y: number;
  alto: number;
  columna: number;
  columnas: number;
}

const HORA = 3_600_000;

export function bloquesDelDia(
  fechas: DateKit, dia: Date, eventos: readonly CalEvent[], tareas: readonly TodoTask[], horas: Horas, hourHeight: number,
): { eventos: BloqueEvento[]; tareas: BloqueTarea[] } {
  const ini = dia.getTime();
  const fin = fechas.addDays(dia, 1).getTime();
  const conHora = eventos.filter((e) => !e.isAllDay);
  const items: LayoutItem[] = conHora.map((e) => ({
    id: e.id, start: new Date(Math.max(e.start.getTime(), ini)), end: new Date(Math.min(e.end.getTime(), fin)),
  }));
  const conDue = tareas.filter((t): t is TodoTask & { due: Date } => t.due !== undefined);
  for (const t of conDue) {
    const span = Math.max(t.durationMin ?? 30, 15) * 60_000;
    items.push({ id: `task-${t.id}`, start: t.due, end: new Date(t.due.getTime() + span) });
  }
  const pos = layout(items);
  const total = (horas.hi - horas.lo) * hourHeight;
  const visible = (y: number, h: number) => y + h > 0 && y < total;

  const bloquesTarea: BloqueTarea[] = [];
  for (const t of conDue) {
    const p = pos.get(`task-${t.id}`);
    if (!p) continue;
    const inicioH = fechas.minutesIntoDay(t.due) / 60 - horas.lo;
    const y = inicioH * hourHeight;
    const alto = Math.max(26, (t.durationMin ?? 30) / 60 * hourHeight - 1);
    if (visible(y, alto)) bloquesTarea.push({ tarea: t, inicioH, y, alto, columna: p.column, columnas: p.columnCount });
  }
  const bloquesEvento: BloqueEvento[] = [];
  for (const e of conHora) {
    const p = pos.get(e.id);
    if (!p) continue;
    const s = Math.max(e.start.getTime(), ini);
    const f = Math.min(e.end.getTime(), fin);
    const inicioH = fechas.minutesIntoDay(new Date(s)) / 60 - horas.lo;
    const durH = Math.max((f - s) / HORA, 1 / 3);
    const y = inicioH * hourHeight;
    const alto = Math.max(20, durH * hourHeight - 1);
    if (visible(y, alto)) bloquesEvento.push({ evento: e, inicioH, durH, y, alto, columna: p.column, columnas: p.columnCount });
  }
  return { eventos: bloquesEvento, tareas: bloquesTarea };
}

export function yAhora(fechas: DateKit, ahora: Date, horas: Horas, hourHeight: number): number | null {
  const y = (fechas.minutesIntoDay(ahora) / 60 - horas.lo) * hourHeight;
  return y >= 0 && y <= (horas.hi - horas.lo) * hourHeight ? y : null;
}

export function horaInicialScroll(fechas: DateKit, ahora: Date): number {
  return Math.max(0, Math.floor(fechas.minutesIntoDay(ahora) / 60) - 2);
}

export interface ColumnaTodoElDia<E, T> {
  eventos: E[];
  tareas: T[];
  exceso: number;
  boton: boolean;
}

export function filaTodoElDia<E, T>(eventos: readonly E[][], tareas: readonly T[][], expandida: boolean): ColumnaTodoElDia<E, T>[] | null {
  if (!eventos.some((l) => l.length) && !tareas.some((l) => l.length)) return null;
  const max = expandida ? 99 : 3;
  return eventos.map((ev, i) => {
    const ta = tareas[i] ?? [];
    const nEv = Math.min(ev.length, max);
    const hueco = Math.max(0, max - nEv);
    const exceso = (ev.length - nEv) + Math.max(0, ta.length - hueco);
    return {
      eventos: ev.slice(0, max),
      tareas: ta.slice(0, hueco),
      exceso,
      boton: exceso > 0 || (expandida && ev.length + ta.length > 3),
    };
  });
}

export function diaCorto(fechas: DateKit, dia: Date): string {
  return fechas.weekdayShort(dia).replace(/\./g, "");
}
