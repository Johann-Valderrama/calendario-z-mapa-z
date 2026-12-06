import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { WPAD } from "../widgets-tareas";
import { VISTAS_CALENDARIO, type VistaCalendario } from "./vista";

export const tipoWidget = (e: Elemento): string | null => {
  if (el.rol(e) !== "widget") return null;
  const w = e.widget;
  const t = typeof w === "object" && w !== null && !Array.isArray(w) ? w.tipo : undefined;
  return typeof t === "string" ? t : null;
};

const ANCHOS: Record<VistaCalendario, number> = { mes: 62, semana: 52, cuatro: 52, dia: 52 };

export function chipsDeVista(e: Elemento): { vista: VistaCalendario; caja: Rect }[] {
  if (tipoWidget(e) !== "calendario") return [];
  const alto = 32, hueco = 8, sitioSello = 340;
  const total = VISTAS_CALENDARIO.reduce((a, v) => a + ANCHOS[v] + hueco, 0) - hueco;
  let x = el.x(e) + el.ancho(e) - WPAD - sitioSello - total;
  const y = el.y(e) + WPAD - 6;
  return VISTAS_CALENDARIO.map((vista) => {
    const caja = { x, y, width: ANCHOS[vista], height: alto };
    x += ANCHOS[vista] + hueco;
    return { vista, caja };
  });
}

const MARGEN_ORIGINAL = 3;

export function margenChip(objetivoMinPx: number, zoom: number): number {
  return Math.max(MARGEN_ORIGINAL, (objetivoMinPx / zoom - 32) / 2);
}

export function vistaEn(e: Elemento, p: { x: number; y: number }, margen = MARGEN_ORIGINAL): VistaCalendario | null {
  const c = chipsDeVista(e).find(({ caja }) =>
    p.x >= caja.x - margen && p.x < caja.x + caja.width + margen && p.y >= caja.y - margen && p.y < caja.y + caja.height + margen);
  return c?.vista ?? null;
}
