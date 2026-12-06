import type { DateKit } from "../fechas";
import { cap } from "../fechas";
import type { TodoProject, TodoTask } from "../modelo";

export type IdCubo = "v" | "h" | "m" | "p" | "d" | "s";

export interface Cubo {
  id: IdCubo;
  titulo: string;
  esVencidas: boolean;
  tasks: TodoTask[];
}

type Dias = Pick<DateKit, "startOfDay" | "addDays" | "isSameDay" | "dayMonth" | "agendaDay" | "timeShort">;

export function cubosDeTareas(f: Dias, todas: readonly TodoTask[], hoy: Date): Cubo[] {
  const ini = f.startOfDay(hoy);
  const manana = f.addDays(ini, 1).getTime();
  const pasado = f.addDays(ini, 2).getTime();
  const semana = f.addDays(ini, 8).getTime();
  const hoyMs = ini.getTime();
  const lista: Record<IdCubo, TodoTask[]> = { v: [], h: [], m: [], p: [], d: [], s: [] };
  for (const t of todas) {
    if (!t.due) { lista.s.push(t); continue; }
    const d = t.due.getTime();
    if (d < hoyMs) lista.v.push(t);
    else if (d < manana) lista.h.push(t);
    else if (d < pasado) lista.m.push(t);
    else if (d < semana) lista.p.push(t);
    else lista.d.push(t);
  }
  const todos: Cubo[] = [
    { id: "v", titulo: "VENCIDAS", esVencidas: true, tasks: lista.v },
    { id: "h", titulo: "HOY", esVencidas: false, tasks: lista.h },
    { id: "m", titulo: "MAÑANA", esVencidas: false, tasks: lista.m },
    { id: "p", titulo: "PRÓXIMOS 7 DÍAS", esVencidas: false, tasks: lista.p },
    { id: "d", titulo: "DESPUÉS", esVencidas: false, tasks: lista.d },
    { id: "s", titulo: "SIN FECHA", esVencidas: false, tasks: lista.s },
  ];
  return todos.filter((c) => c.tasks.length > 0);
}

export function etiquetaFecha(f: Dias, t: TodoTask, vencida: boolean, hoy: Date): string | null {
  const d = t.due;
  if (!d) return null;
  if (vencida) return `Venció ${f.dayMonth(d)}`;
  const ini = f.startOfDay(hoy);
  const prefijo = f.isSameDay(d, ini) ? "Hoy" : f.isSameDay(d, f.addDays(ini, 1)) ? "Mañana" : cap(f.agendaDay(d));
  return t.hasTime ? `${prefijo} ${f.timeShort(d)}` : prefijo;
}

export function nombreProyecto(proyectos: readonly TodoProject[], t: TodoTask): string {
  const p = t.projectId === undefined ? undefined : proyectos.find((x) => x.id === t.projectId);
  return p ? p.name : "📥 Bandeja";
}

export function nombreProyectoDetalle(proyectos: readonly TodoProject[], t: TodoTask): string {
  const p = t.projectId === undefined ? undefined : proyectos.find((x) => x.id === t.projectId);
  return p ? p.name : "📥 Bandeja de entrada";
}

export const prioridadApi = (ui: number): number => 5 - ui;
export const prioridadUi = (api: number): number => 5 - Math.max(1, Math.min(api, 4));

export const DURACIONES = [15, 30, 45, 60, 90, 120] as const;
