import { aLocal, caja, distanciaASegmento, puntosDe, type Punto, type Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { diametro, opcionesDe, puntosDe as puntosTinta } from "../tinta";


export type Alcance = "tinta" | "todo";
export interface AjustesGoma { grosor: number; alcance: Alcance }

export const GROSORES_GOMA: readonly number[] = [8, 16, 28, 48, 80];
export const ALCANCES: readonly { id: Alcance; nombre: string; ayuda: string }[] = [
  { id: "tinta", nombre: "Tinta", ayuda: "Solo se lleva trazos" },
  { id: "todo", nombre: "Todo", ayuda: "Se lleva lo que toque" },
];
export const MINIMO_PANTALLA = 11;
export const MAXIMO_PANTALLA = 260;
export const AJUSTES_INICIALES: AjustesGoma = { grosor: 24, alcance: "tinta" };
const ANCHO_MAX_TINTA = 1.26;

export function radioMundo(g: AjustesGoma, zoom: number): number {
  const z = Math.max(0.0001, zoom);
  const enPantalla = Math.min(Math.max((g.grosor / 2) * z, MINIMO_PANTALLA / 2), MAXIMO_PANTALLA / 2);
  return enPantalla / z;
}
export const radioPantalla = (g: AjustesGoma, zoom: number) => radioMundo(g, zoom) * Math.max(0.0001, zoom);

export function grosorAjustado(actual: number, pasos: number): number {
  if (pasos === 0) return actual;
  let i = 0, mejor = Infinity;
  GROSORES_GOMA.forEach((g, k) => { const d = Math.abs(g - actual); if (d < mejor) { mejor = d; i = k; } });
  return GROSORES_GOMA[Math.max(0, Math.min(GROSORES_GOMA.length - 1, i + pasos))];
}

const medioTrazo = (e: Elemento) => diametro(opcionesDe(e)) * 0.5 * ANCHO_MAX_TINTA;

export function distanciaACaja(r: Rect, p: Punto): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height));
  return Math.hypot(dx, dy);
}
export function distanciaAlBorde(r: Rect, p: Punto): number {
  const dentro = p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
  if (!dentro) return distanciaACaja(r, p);
  return Math.min(p.x - r.x, r.x + r.width - p.x, p.y - r.y, r.y + r.height - p.y);
}

export function alcanza(e: Elemento, centro: Punto, radio: number, alcance: Alcance): boolean {
  if (el.bloqueado(e)) return false;
  const tipo = el.tipo(e);
  if (alcance === "tinta" && tipo !== "ink") return false;
  const p = aLocal(e, centro);
  switch (tipo) {
    case "ink": {
      const pts = puntosTinta(e);
      const ox = el.x(e), oy = el.y(e);
      if (pts.length === 0) return false;
      if (pts.length === 1) return Math.hypot(p.x - (ox + pts[0].x), p.y - (oy + pts[0].y)) <= radio + medioTrazo(e);
      const alc = radio + medioTrazo(e);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = { x: ox + pts[i].x, y: oy + pts[i].y }, b = { x: ox + pts[i + 1].x, y: oy + pts[i + 1].y };
        if (distanciaASegmento(p, a, b) <= alc) return true;
      }
      return false;
    }
    case "connector": {
      const r = puntosDe(e.points);
      for (let i = 0; i < r.length - 1; i++) if (distanciaASegmento(p, r[i], r[i + 1]) <= radio) return true;
      return false;
    }
    case "frame": return distanciaAlBorde(caja(e), p) <= radio;
    default: return distanciaACaja(caja(e), p) <= radio;
  }
}

export const alcanzados = (els: readonly Elemento[], centro: Punto, radio: number, alcance: Alcance): string[] =>
  els.filter((e) => alcanza(e, centro, radio, alcance)).map((e) => el.id(e));
