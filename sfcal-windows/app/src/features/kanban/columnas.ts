import type { TodoProject, TodoSection, TodoTask } from "../modelo";
import { canon } from "../todoist";

export const ID_BACKLOG = "__backlog";
export const ID_HECHO = "__done";
export const WIP_HACIENDO = 1;
export const TOPE_BACKLOG = 15;

export interface Columna {
  id: string;
  emoji: string;
  titulo: string;
  nombreSeccion: string | null;
  hecha: boolean;
  tareas: readonly TodoTask[];
  wip?: number;
  tope?: number;
}

function menorEscalar(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

export function ordenarTarjetas(ts: readonly TodoTask[]): TodoTask[] {
  const futuro = Infinity;
  return [...ts].sort((a, b) => (a.priority !== b.priority ? b.priority - a.priority : (a.due?.getTime() ?? futuro) - (b.due?.getTime() ?? futuro) || 0));
}

export function columnasDelTablero(secciones: readonly TodoSection[], activas: readonly TodoTask[], hechas: readonly TodoTask[]): Columna[] {
  const canonDeSeccion = new Map<string, string>();
  const titulosPropios = new Map<string, string>();
  for (const s of secciones) {
    const c = canon(s.name);
    canonDeSeccion.set(s.id, c);
    if (c !== "por hacer" && c !== "haciendo" && !titulosPropios.has(c)) titulosPropios.set(c, s.name);
  }
  const porColumna = new Map<string, TodoTask[]>();
  for (const t of activas) {
    const c = t.sectionId !== undefined ? canonDeSeccion.get(t.sectionId) : undefined;
    const clave = c ?? ID_BACKLOG;
    const lista = porColumna.get(clave);
    if (lista) lista.push(t); else porColumna.set(clave, [t]);
  }
  const de = (id: string) => ordenarTarjetas(porColumna.get(id) ?? []);
  const salida: Columna[] = [
    { id: ID_BACKLOG, emoji: "📥", titulo: "Backlog", nombreSeccion: null, hecha: false, tareas: de(ID_BACKLOG), tope: TOPE_BACKLOG },
    { id: "por hacer", emoji: "📋", titulo: "Por hacer", nombreSeccion: "Por hacer", hecha: false, tareas: de("por hacer") },
    { id: "haciendo", emoji: "🔥", titulo: "Haciendo", nombreSeccion: "Haciendo", hecha: false, tareas: de("haciendo"), wip: WIP_HACIENDO },
  ];
  for (const [c, titulo] of [...titulosPropios].sort((a, b) => menorEscalar(a[1], b[1]))) {
    salida.push({ id: c, emoji: "▫️", titulo, nombreSeccion: titulo, hecha: false, tareas: de(c) });
  }
  salida.push({ id: ID_HECHO, emoji: "✅", titulo: "Hecho hoy", nombreSeccion: null, hecha: true, tareas: hechas });
  return salida;
}

export function nombreDeProyecto(t: TodoTask, proyectos: readonly TodoProject[]): string {
  const p = t.projectId !== undefined ? proyectos.find((x) => x.id === t.projectId) : undefined;
  return p ? p.name : "Inbox";
}

interface SegmentadorDeGrafemas { segment(s: string): Iterable<{ segment: string }> }
const segmentador = new (Intl as unknown as { Segmenter: new (l: string, o: { granularity: "grapheme" }) => SegmentadorDeGrafemas }).Segmenter("es", { granularity: "grapheme" });
const primerGrafema = (s: string): string => {
  for (const { segment } of segmentador.segment(s)) return segment;
  return "";
};

export function insigniaDeProyecto(t: TodoTask, proyectos: readonly TodoProject[]): string {
  const p = t.projectId !== undefined ? proyectos.find((x) => x.id === t.projectId) : undefined;
  if (!p) return "📥";
  const g = primerGrafema(p.name);
  return g !== "" && !/^[\p{L}\p{N}]/u.test(g) ? g : "📥";
}

export interface ChipFecha {
  texto: string;
  tono: "rojo" | "hoy" | "apagado";
}

export interface RelojFechas {
  startOfDay(d: Date): Date;
  isSameDay(a: Date, b: Date): boolean;
  timeShort(d: Date): string;
  dayMonth(d: Date): string;
}

export function chipDeFecha(t: TodoTask, f: RelojFechas, ahora: Date): ChipFecha | null {
  const d = t.due;
  if (!d) return null;
  if (d.getTime() < f.startOfDay(ahora).getTime()) return { texto: "venció", tono: "rojo" };
  if (f.isSameDay(d, ahora)) return { texto: t.hasTime ? f.timeShort(d) : "hoy", tono: "hoy" };
  return { texto: f.dayMonth(d), tono: "apagado" };
}

export type AccionSoltar =
  | { tipo: "reabrir"; tarea: TodoTask; columna: string | null }
  | { tipo: "completar"; tarea: TodoTask }
  | { tipo: "mover"; tarea: TodoTask; columna: string | null };

export function columnaActual(t: TodoTask, secciones: readonly TodoSection[]): string {
  const s = t.sectionId !== undefined ? secciones.find((x) => x.id === t.sectionId) : undefined;
  return s ? canon(s.name) : ID_BACKLOG;
}

export function accionDeSoltar(
  id: string, destino: Columna, hechas: readonly TodoTask[], activas: readonly TodoTask[], secciones: readonly TodoSection[],
): AccionSoltar | null {
  const hecha = hechas.find((t) => t.id === id);
  if (hecha) return destino.hecha ? null : { tipo: "reabrir", tarea: hecha, columna: destino.nombreSeccion };
  const tarea = activas.find((t) => t.id === id);
  if (!tarea) return null;
  if (destino.hecha) return { tipo: "completar", tarea };
  if (columnaActual(tarea, secciones) === destino.id) return null;
  return { tipo: "mover", tarea, columna: destino.nombreSeccion };
}
