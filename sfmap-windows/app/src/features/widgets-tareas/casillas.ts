import type { Rect } from "../lienzo";

export const LADO_CASILLA = 19;
const MARGEN_ORIGINAL = 5;

const porWidget = new Map<string, { id: string; caja: Rect }[]>();
const cerradas = new Set<string>();

export function reiniciarCasillas(idWidget: string): { id: string; caja: Rect }[] {
  const lista: { id: string; caja: Rect }[] = [];
  porWidget.set(idWidget, lista);
  return lista;
}

export function margenCasilla(objetivoMinPx: number, zoom: number): number {
  return Math.max(MARGEN_ORIGINAL, (objetivoMinPx / zoom - LADO_CASILLA) / 2);
}

export function tareaEn(idWidget: string, p: { x: number; y: number }, margen = MARGEN_ORIGINAL): string | null {
  const c = (porWidget.get(idWidget) ?? []).find(({ caja }) =>
    p.x >= caja.x - margen && p.x <= caja.x + caja.width + margen && p.y >= caja.y - margen && p.y <= caja.y + caja.height + margen);
  return c?.id ?? null;
}

export const casillasDe = (idWidget: string): readonly { id: string; caja: Rect }[] => porWidget.get(idWidget) ?? [];

export const tareasCerradas =(): ReadonlySet<string> => cerradas;
export const estaCerrada = (id: string): boolean => cerradas.has(id);
export const marcarCerrada = (id: string): void => { cerradas.add(id); };
export const desmarcarCerrada = (id: string): void => { cerradas.delete(id); };
export const limpiarCerradas = (): void => { cerradas.clear(); };
