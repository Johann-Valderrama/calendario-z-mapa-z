import { parsearColor } from "../tema";


export interface Caja { x: number; y: number; w: number; h: number }
export interface Rgb { r: number; g: number; b: number }

export const CUADRO = 80;
export const BARRA = 14;
export const HUECO = 6;
export const AIRE = 10;
export const ALTO = AIRE + CUADRO + HUECO + BARRA;

export const cajasEspectro = (x: number, y: number, ancho: number): { cuadro: Caja; tono: Caja } => ({
  cuadro: { x, y: y + AIRE, w: ancho, h: CUADRO },
  tono: { x, y: y + AIRE + CUADRO + HUECO, w: ancho, h: BARRA },
});

const acotar = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const dentro = (c: Caja, px: number, py: number, dx = 0, dy = 0) =>
  px >= c.x - dx && px < c.x + c.w + dx && py >= c.y - dy && py < c.y + c.h + dy;

export function hsvARgb(h: number, s: number, v: number): Rgb {
  const hh = (((h % 1) + 1) % 1) * 6, i = Math.floor(hh), fr = hh - i;
  const p = v * (1 - s), q = v * (1 - s * fr), t = v * (1 - s * (1 - fr));
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return { r: r * 255, g: g * 255, b: b * 255 };
}

export function rgbAHsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === R) h = ((G - B) / d + 6) % 6;
    else if (mx === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h /= 6;
  }
  return { h, s: mx === 0 ? 0 : d / mx, v: mx };
}

export function hex({ r, g, b }: Rgb): string {
  const x = (n: number) => Math.round(acotar(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${x(r)}${x(g)}${x(b)}`;
}

export function rgba({ r, g, b }: Rgb, alfa: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alfa.toFixed(2)})`;
}

export function leer(texto: string): Rgb | null {
  const t = texto.trim();
  if (!t) return null;
  const c = parsearColor(t) ?? parsearColor("#" + t);
  return c ? { r: c.r, g: c.g, b: c.b } : null;
}

export function matiz(base: Rgb, porDefecto = 0.75): number {
  const hsv = rgbAHsv(base);
  return hsv.s > 0.04 ? hsv.h : porDefecto;
}

export function puntoDe(base: Rgb, cuadro: Caja): { x: number; y: number } {
  const { s, v } = rgbAHsv(base);
  return { x: cuadro.x + s * cuadro.w, y: cuadro.y + (1 - v) * cuadro.h };
}

export type Zona = "cuadro" | "tono";

export function zona(px: number, py: number, cuadro: Caja, tono: Caja): Zona | null {
  if (dentro(cuadro, px, py, 3, 3)) return "cuadro";
  if (dentro(tono, px, py, 0, 5)) return "tono";
  return null;
}

export function colorEn(
  px: number, py: number, z: Zona, cuadro: Caja, tono: Caja, base: Rgb, hayColor: boolean,
  puntoNuevo: { x: number; y: number } = { x: 0.85, y: 0.15 },
): Rgb {
  if (z === "cuadro") {
    return hsvARgb(matiz(base), acotar((px - cuadro.x) / cuadro.w), acotar(1 - (py - cuadro.y) / cuadro.h));
  }
  const hsv = rgbAHsv(base);
  const vivo = hayColor && hsv.s > 0.04;
  return hsvARgb(acotar((px - tono.x) / tono.w), vivo ? hsv.s : puntoNuevo.x, vivo ? hsv.v : 1 - puntoNuevo.y);
}


export const TOPE_RECIENTES = 6;
export const ALTO_RECIENTES = 42;

export interface Almacen {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function almacenLocal(): Almacen {
  const memoria = new Map<string, string>();
  const enMemoria: Almacen = {
    getItem: (k) => memoria.get(k) ?? null,
    setItem: (k, v) => void memoria.set(k, v),
    removeItem: (k) => void memoria.delete(k),
  };
  try {
    const s = globalThis.localStorage;
    if (!s) return enMemoria;
    const sonda = "recientes.__sonda";
    s.setItem(sonda, "1");
    s.removeItem(sonda);
    return {
      getItem: (k) => { try { return s.getItem(k); } catch { return memoria.get(k) ?? null; } },
      setItem: (k, v) => { try { s.setItem(k, v); } catch { memoria.set(k, v); } },
      removeItem: (k) => { try { s.removeItem(k); } catch { memoria.delete(k); } },
    };
  } catch {
    return enMemoria;
  }
}

export class Recientes {
  constructor(private almacen: Almacen = almacenLocal()) {}

  private clave = (ambito: string) => `recientes.${ambito}`;

  lista(ambito: string): string[] {
    try {
      const v = JSON.parse(this.almacen.getItem(this.clave(ambito)) ?? "[]");
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, TOPE_RECIENTES) : [];
    } catch {
      return [];
    }
  }

  recordar(color: string, ambito: string): void {
    const l = this.lista(ambito).filter((c) => c.toLowerCase() !== color.toLowerCase());
    l.unshift(color);
    this.almacen.setItem(this.clave(ambito), JSON.stringify(l.slice(0, TOPE_RECIENTES)));
  }

  olvidarTodo(ambito: string): void { this.almacen.removeItem(this.clave(ambito)); }
}
