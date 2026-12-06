import type { DateKit } from "../dia";

export type VistaCalendario = "mes" | "semana" | "cuatro" | "dia";

export const VISTAS_CALENDARIO: readonly VistaCalendario[] = ["mes", "semana", "cuatro", "dia"];

const SFCAL: Record<VistaCalendario, string> = { mes: "month", semana: "week", cuatro: "fourDay", dia: "day" };
const ROTULO: Record<VistaCalendario, string> = { mes: "MES", semana: "7D", cuatro: "4D", dia: "1D" };

export const vistaSfcal = (v: VistaCalendario): string => SFCAL[v];
export const rotuloVista = (v: VistaCalendario): string => ROTULO[v];
export const esVistaCalendario = (v: unknown): v is VistaCalendario =>
  typeof v === "string" && (VISTAS_CALENDARIO as readonly string[]).includes(v);

export function diasDeVista(v: VistaCalendario, kit: DateKit, hoy: Date): Date[] {
  switch (v) {
    case "mes": return kit.monthGrid(hoy);
    case "semana": return kit.weekDays(hoy);
    case "cuatro": return [0, 1, 2, 3].map((i) => kit.addDays(kit.startOfDay(hoy), i));
    case "dia": return [kit.startOfDay(hoy)];
  }
}

const CLAVE = "sfmap.vistaCal";
let enMemoria: VistaCalendario | null = null;
let forzada: VistaCalendario | null = null;

const almacen = (): Storage | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

export function vistaCalendarioElegida(): VistaCalendario {
  if (forzada !== null) return forzada;
  let v: string | null = enMemoria;
  try { v = almacen()?.getItem(CLAVE) ?? v; } catch { v = enMemoria; }
  return esVistaCalendario(v) ? v : "semana";
}

export function elegirVistaCalendario(v: VistaCalendario): void {
  enMemoria = v;
  try { almacen()?.setItem(CLAVE, v); } catch { return; }
}

export function forzarVistaCalendario(v: VistaCalendario | null): void {
  forzada = v;
}
