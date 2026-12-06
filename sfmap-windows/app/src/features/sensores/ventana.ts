import { el, type Elemento } from "../modelo";

export type VentanaSensor = "semana" | "mes" | "trimestre";

export const VENTANAS: readonly VentanaSensor[] = ["semana", "mes", "trimestre"];
export const DIAS: Record<VentanaSensor, number> = { semana: 7, mes: 30, trimestre: 90 };
export const ROTULO: Record<VentanaSensor, string> = { semana: "7D", mes: "30D", trimestre: "90D" };

const CLAVE = "sfmap.ventanaSensor";
const esVentana = (v: unknown): v is VentanaSensor => typeof v === "string" && (VENTANAS as readonly string[]).includes(v);

let enMemoria: VentanaSensor | null = null;
let forzada: VentanaSensor | null = null;
const almacen = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function ventanaElegida(): VentanaSensor {
  if (forzada !== null) return forzada;
  let v: string | null = enMemoria;
  try { v = almacen()?.getItem(CLAVE) ?? v; } catch { }
  return esVentana(v) ? v : "semana";
}

export function elegirVentana(v: VentanaSensor): void {
  enMemoria = v;
  try { almacen()?.setItem(CLAVE, v); } catch { }
}

export function forzarVentana(v: VentanaSensor | null): void {
  forzada = v;
}

export interface Chip { ventana: VentanaSensor; x: number; y: number; width: number; height: number }

export function chipsDeVentana(e: Elemento): Chip[] {
  if (el.tipo(e) !== "frame" || e.ventanas !== true) return [];
  const alto = 30, hueco = 8, ancho = 62;
  const total = VENTANAS.length * (ancho + hueco) - hueco;
  let x = el.x(e) + el.ancho(e) - 26 - total;
  const y = el.y(e) - alto - 4;
  return VENTANAS.map((ventana) => {
    const c = { ventana, x, y, width: ancho, height: alto };
    x += ancho + hueco;
    return c;
  });
}

export function ventanaEn(e: Elemento, p: { x: number; y: number }): VentanaSensor | null {
  const c = chipsDeVentana(e).find((k) => p.x >= k.x - 3 && p.x <= k.x + k.width + 3 && p.y >= k.y - 3 && p.y <= k.y + k.height + 3);
  return c ? c.ventana : null;
}
