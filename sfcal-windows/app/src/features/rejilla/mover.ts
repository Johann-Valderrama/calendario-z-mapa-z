import type { DateKit } from "../fechas";
import type { CalEvent } from "../modelo";

export const DISTANCIA_MOVER = 5;
export const DISTANCIA_ESTIRAR = 3;
export const FRANJA_ESTIRAR = 8;

const MIN = 60_000;

function redondear(x: number): number {
  return Math.sign(x) * Math.round(Math.abs(x)) || 0;
}

function acotar(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

export type TipoGesto = "mover" | "estirar";

export interface Previa {
  tipo: TipoGesto;
  dDias: number;
  dMin: number;
}

export function superaUmbral(tipo: TipoGesto, dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= (tipo === "mover" ? DISTANCIA_MOVER : DISTANCIA_ESTIRAR);
}

export function deltaDias(dx: number, anchoCol: number, diaIdx: number, dias: number): number {
  return acotar(redondear(dx / anchoCol), -diaIdx, dias - 1 - diaIdx) || 0;
}

export function deltaMinutos(dy: number, hourHeight: number): number {
  return redondear(((dy / hourHeight) * 60) / 15) * 15;
}

export function previa(tipo: TipoGesto, dx: number, dy: number, anchoCol: number, diaIdx: number, dias: number, hourHeight: number): Previa {
  return tipo === "mover"
    ? { tipo, dDias: deltaDias(dx, anchoCol, diaIdx, dias), dMin: deltaMinutos(dy, hourHeight) }
    : { tipo, dDias: 0, dMin: deltaMinutos(dy, hourHeight) };
}

export function altoPrevio(altoBase: number, p: Previa, hourHeight: number): number {
  return p.tipo === "estirar" ? Math.max(18, altoBase + (p.dMin / 60) * hourHeight) : Math.max(18, altoBase);
}

export function rangoMovido(fechas: DateKit, e: CalEvent, dDias: number, dMin: number): { start: Date; end: Date } {
  const start = new Date(fechas.addDays(e.start, dDias).getTime() + dMin * MIN);
  return { start, end: new Date(start.getTime() + (e.end.getTime() - e.start.getTime())) };
}

export function finEstirado(e: CalEvent, dMin: number): Date {
  return new Date(Math.max(e.start.getTime() + 15 * MIN, e.end.getTime() + dMin * MIN));
}

export function etiquetaPrevia(fechas: DateKit, e: CalEvent, p: Previa | null): string {
  if (!p) return `${fechas.timeShort(e.start)} – ${fechas.timeShort(e.end)}`;
  if (p.tipo === "estirar") return `${fechas.timeShort(e.start)} – ${fechas.timeShort(new Date(e.end.getTime() + p.dMin * MIN))}`;
  const r = rangoMovido(fechas, e, p.dDias, p.dMin);
  return `${fechas.timeShort(r.start)} – ${fechas.timeShort(r.end)}`;
}

export function rangoAlSoltar(fechas: DateKit, e: CalEvent, p: Previa): { start: Date; end: Date } | null {
  if (p.tipo === "mover") return p.dDias !== 0 || p.dMin !== 0 ? rangoMovido(fechas, e, p.dDias, p.dMin) : null;
  return p.dMin !== 0 ? { start: e.start, end: finEstirado(e, p.dMin) } : null;
}
