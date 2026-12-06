import { masDias } from "../dia";
import type { TareaDia } from "../fuentes-dia";

export type VistaTareas = "hoy" | "siete" | "todo";

export const VISTAS: readonly VistaTareas[] = ["hoy", "siete", "todo"];

const TITULOS: Record<VistaTareas, string> = { hoy: "Hoy", siete: "7 días", todo: "Todo" };
export const tituloVista = (v: VistaTareas): string => TITULOS[v];
export const esVista = (v: unknown): v is VistaTareas => typeof v === "string" && (VISTAS as readonly string[]).includes(v);

const CLAVE = "sfmap.vistaTareas";
let enMemoria: VistaTareas | null = null;
let hechos = false;
let backlog = false;

const almacen = (): Storage | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

export function vistaElegida(): VistaTareas {
  let v: string | null = enMemoria;
  try { v = almacen()?.getItem(CLAVE) ?? v; } catch { }
  return esVista(v) ? v : "hoy";
}

export function elegirVista(v: VistaTareas): void {
  enMemoria = v;
  try { almacen()?.setItem(CLAVE, v); } catch { }
}

export const hechosAbiertos = (): boolean => hechos;
export const backlogAbierto = (): boolean => backlog;
export const abrirHechos = (abierto: boolean): void => { hechos = abierto; };
export const abrirBacklog = (abierto: boolean): void => { backlog = abierto; };

export type Grupo = [nombre: string, tareas: TareaDia[]];

const nfc = (s: string) => s.normalize("NFC");
const cmp = (a: string, b: string) => { const x = nfc(a), y = nfc(b); return x < y ? -1 : x > y ? 1 : 0; };
const orden = (a: TareaDia, b: TareaDia) => a.prioridad - b.prioridad || cmp(a.hora ?? "", b.hora ?? "") || cmp(a.contenido, b.contenido);

export function grupos(ts: readonly TareaDia[], hoy: string, vista: VistaTareas, cerradas: ReadonlySet<string>): Grupo[] {
  const fin = masDias(hoy, 6);
  const vivos = ts.filter((t) => !cerradas.has(t.id));
  if (vista === "hoy") {
    return [
      ["En curso", vivos.filter((t) => t.estado === "Haciendo").sort(orden)],
      ["Vencidas", vivos.filter((t) => t.estado !== "Haciendo" && t.dia !== null && t.dia < hoy).sort(orden)],
      ["Hoy", vivos.filter((t) => t.estado !== "Haciendo" && t.dia === hoy).sort(orden)],
    ];
  }
  const fechadas = vivos.filter((t): t is TareaDia & { dia: string } => t.dia !== null && (vista === "todo" || t.dia <= fin));
  const dias = [...new Set(fechadas.map((t) => t.dia))].sort(cmp);
  return dias.map((d): Grupo => [d === hoy ? "Hoy" : d < hoy ? `Vencidas · ${d}` : d, fechadas.filter((t) => t.dia === d).sort(orden)]);
}
