import type { Elemento } from "../modelo";


export interface Fraccion { x: number; y: number; w: number; h: number }

export function recorteDe(e: Elemento): Fraccion {
  const c = e.crop;
  if (typeof c === "object" && c !== null && !Array.isArray(c)) {
    const w = Number(c.w), h = Number(c.h);
    if (w > 0 && h > 0) return { x: Number(c.x) || 0, y: Number(c.y) || 0, w, h };
  }
  return { x: 0, y: 0, w: 1, h: 1 };
}

export function recorteEnPixeles(c: Fraccion, ancho: number, alto: number) {
  if (c.x === 0 && c.y === 0 && c.w === 1 && c.h === 1) return null;
  const x0 = Math.max(0, Math.round(c.x * ancho)), y0 = Math.max(0, Math.round(c.y * alto));
  const x1 = Math.min(ancho, Math.round(c.x * ancho) + Math.max(1, Math.round(c.w * ancho)));
  const y1 = Math.min(alto, Math.round(c.y * alto) + Math.max(1, Math.round(c.h * alto)));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
