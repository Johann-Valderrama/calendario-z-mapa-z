import type { Punto, Rect } from "../lienzo";


export const ANCHO = 220;
export const ALTO = 150;
export const PAD = 9;
export const MIN_FORMA = 1.5;
export const ANCHO_MIN_CON_PANEL = 1100;

export interface Vista { ancho: number; alto: number }
export interface CamaraMin { x: number; y: number; zoom: number }
export interface Transformada { escala: number; dx: number; dy: number }

export const visibleDe = (c: CamaraMin, v: Vista): Rect =>
  ({ x: c.x - v.ancho / 2 / c.zoom, y: c.y - v.alto / 2 / c.zoom, width: v.ancho / c.zoom, height: v.alto / c.zoom });

const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};

export function mundoDe(cajas: Iterable<Rect>, c: CamaraMin, v: Vista): Rect | null {
  let r: Rect | null = null;
  for (const b of cajas) r = r ? union(r, b) : b;
  if (!(v.ancho > 0)) return r;
  const visible = visibleDe(c, v);
  return r ? union(r, visible) : visible;
}

export function transformar(m: Rect, ancho = ANCHO, alto = ALTO): Transformada {
  const dispW = ancho - PAD * 2, dispH = alto - PAD * 2;
  const escala = Math.min(dispW / Math.max(1, m.width), dispH / Math.max(1, m.height));
  return { escala, dx: PAD + (dispW - m.width * escala) / 2 - m.x * escala, dy: PAD + (dispH - m.height * escala) / 2 - m.y * escala };
}

export const aVista = (r: Rect, t: Transformada): Rect =>
  ({ x: r.x * t.escala + t.dx, y: r.y * t.escala + t.dy, width: Math.max(MIN_FORMA, r.width * t.escala), height: Math.max(MIN_FORMA, r.height * t.escala) });

export const aMundo = (p: Punto, t: Transformada): Punto => ({ x: (p.x - t.dx) / t.escala, y: (p.y - t.dy) / t.escala });

export const minimapaVisible = (activado: boolean, panelAbierto: boolean, anchoVentana: number): boolean =>
  activado && !(panelAbierto && anchoVentana < ANCHO_MIN_CON_PANEL);
