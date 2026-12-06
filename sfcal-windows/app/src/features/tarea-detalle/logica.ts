import type { DateKit } from "../fechas";
import { cap } from "../fechas";
import type { TodoNewTask, TodoTask } from "../modelo";

export const DURACIONES: readonly number[] = [15, 30, 45, 60, 90, 120];
export const DURACION_DEFECTO = 30;

export const prioridadApi = (ui: number): number => 5 - ui;
export const prioridadUI = (api: number): number => 5 - Math.max(1, Math.min(api, 4));

export function recortar(s: string): string {
  return s.replace(/^[\p{Zs}\t]+|[\p{Zs}\t]+$/gu, "");
}

export function calcularDue(fechas: DateKit, dia: Date, conHora: boolean, hora: Date): Date {
  const inicio = fechas.startOfDay(dia);
  return conHora ? new Date(inicio.getTime() + Math.floor(fechas.minutesIntoDay(hora)) * 60_000) : inicio;
}


export const BANDEJA = "📥 Bandeja de entrada";

export interface DatosComposer {
  content: string;
  descripcion: string;
  projectId: string | null;
  prioridadUI: number;
  etiquetas: ReadonlySet<string>;
  dia: Date;
  conHora: boolean;
  hora: Date;
  duracion: number;
}

export function etiquetasVisibles(todas: readonly string[], elegidas: ReadonlySet<string>): string[] {
  return [...new Set([...todas, ...elegidas])].sort();
}

export function filasDe4<T>(lista: readonly T[]): T[][] {
  const filas: T[][] = [];
  for (let i = 0; i < lista.length; i += 4) filas.push(lista.slice(i, i + 4));
  return filas;
}

export function resumenComposer(fechas: DateKit, d: DatosComposer, nombreProyecto: string): string {
  const partes = [`→ ${nombreProyecto}`, `P${d.prioridadUI}`];
  partes.push(d.conHora ? `${fechas.timeShort(d.hora)} · ${d.duracion}m` : cap(fechas.dayMonth(d.dia)));
  if (d.etiquetas.size > 0) partes.push("@" + [...d.etiquetas].sort().join(" @"));
  partes.push("· se proyecta a Google/Apple");
  return partes.join(" · ");
}

export function armarNuevaTarea(fechas: DateKit, d: DatosComposer): TodoNewTask {
  return {
    content: d.content,
    description: d.descripcion,
    projectId: d.projectId ?? undefined,
    priority: prioridadApi(d.prioridadUI),
    labels: [...d.etiquetas].sort(),
    due: calcularDue(fechas, d.dia, d.conHora, d.hora),
    hasTime: d.conHora,
    durationMin: d.conHora ? d.duracion : undefined,
  };
}


export interface DatosDetalle {
  content: string;
  prioridadUI: number;
  dia: Date;
  conHora: boolean;
  hora: Date;
  duracion: number;
}

export function cargarDetalle(t: TodoTask, ahora: Date): DatosDetalle {
  return {
    content: t.content,
    prioridadUI: prioridadUI(t.priority),
    dia: t.due ?? ahora,
    conHora: t.due !== undefined ? t.hasTime : false,
    hora: t.due !== undefined && t.hasTime ? t.due : ahora,
    duracion: t.durationMin ?? DURACION_DEFECTO,
  };
}

export function armarCambios(fechas: DateKit, t: TodoTask, d: DatosDetalle) {
  const limpio = recortar(d.content);
  return {
    content: limpio === "" ? t.content : limpio,
    priority: prioridadApi(d.prioridadUI),
    due: calcularDue(fechas, d.dia, d.conHora, d.hora),
    hasTime: d.conHora,
    durationMin: d.conHora ? d.duracion : undefined,
  };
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
