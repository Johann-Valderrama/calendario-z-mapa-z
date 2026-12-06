import type { Punto, Rect } from "../lienzo";
import { el, num, type Elemento, type Json, type JsonObjeto } from "../modelo";

export { esMecanismo, tipoMecanismo, inicial } from "../lazo";

const objeto = (v: Json | undefined): JsonObjeto =>
  v && typeof v === "object" && !Array.isArray(v) ? v : {};
const datos = (e: Elemento): JsonObjeto => objeto(e.mecanismo);
const texto = (v: Json | undefined): string | undefined => (typeof v === "string" ? v : undefined);
const lista = (v: Json | undefined): Json[] | undefined => (Array.isArray(v) ? v : undefined);

export const rotulo = (e: Elemento): string => texto(datos(e).rotulo) ?? "";

export interface Pieza { radio: number; dientes: number; rotulo: string }

const dientes = (v: Json | undefined) => Math.max(5, Math.trunc(num(v) ?? 12));

export function piezas(e: Elemento): Pieza[] {
  const ls = lista(datos(e).piezas);
  if (!ls || ls.length === 0) {
    return [{ radio: 1.0, dientes: 18, rotulo: "" }, { radio: 0.62, dientes: 11, rotulo: "" }, { radio: 0.40, dientes: 7, rotulo: "" }];
  }
  return ls.map((v) => {
    const p = objeto(v);
    return { radio: Math.max(0.15, Math.min(1, num(p.radio) ?? 0.6)), dientes: dientes(p.dientes), rotulo: texto(p.rotulo) ?? "" };
  });
}

export function piezasCrudas(e: Elemento): Pieza[] {
  const ls = lista(datos(e).piezas);
  if (!ls) return [];
  return ls.map((v) => {
    const p = objeto(v);
    return { radio: num(p.radio) ?? 1, dientes: dientes(p.dientes), rotulo: texto(p.rotulo) ?? "" };
  });
}

export function riel(e: Elemento): Rect {
  const alto = 22;
  const margen = Math.min(40, el.ancho(e) * 0.08);
  const hueco = rotulo(e) === "" ? 0 : Math.min(160, el.ancho(e) * 0.30);
  return { x: el.x(e) + margen + hueco, y: el.y(e) + el.alto(e) - alto - 26, width: el.ancho(e) - margen * 2 - hueco, height: alto };
}

export function zonaDial(e: Elemento): Rect {
  const r = riel(e);
  return { x: r.x - 20, y: r.y - 26, width: r.width + 40, height: r.height + 52 };
}

export function valorEn(e: Elemento, p: Punto): number {
  const r = riel(e);
  if (!(r.width > 0)) return 0;
  return Math.max(0, Math.min(1, (p.x - r.x) / r.width));
}

export interface PuntoDato { x: number; y: number; rotulo: string; apagado: boolean }

export function puntos(e: Elemento): PuntoDato[] {
  const ls = lista(datos(e).puntos);
  if (!ls) return [];
  return ls.map((v) => {
    const p = objeto(v);
    return { x: num(p.x) ?? 0, y: num(p.y) ?? 0, rotulo: texto(p.rotulo) ?? "", apagado: typeof p.apagado === "boolean" ? p.apagado : false };
  });
}

export const plano = (e: Elemento): Rect =>
  ({ x: el.x(e) + 150, y: el.y(e) + 40, width: el.ancho(e) - 200, height: el.alto(e) - 130 });

export function ejeX(e: Elemento): [number, number] {
  const ps = puntos(e), d = datos(e);
  const xs = ps.map((p) => p.x);
  const x0 = num(d.x0) ?? (xs.length ? Math.min(...xs) : 0);
  const x1 = num(d.x1) ?? (xs.length ? Math.max(...xs) : 1);
  return [x0, x1 > x0 ? x1 : x0 + 1];
}

export function ejeY(e: Elemento): number {
  const ys = puntos(e).map((p) => p.y);
  return num(datos(e).y1) ?? Math.max(1, ys.length ? Math.max(...ys) : 1);
}

export const marcasY = (e: Elemento): { v: number; t: string }[] => {
  const out: { v: number; t: string }[] = [];
  for (const m of lista(datos(e).marcasY) ?? []) {
    const o = objeto(m), v = num(o.v);
    if (v !== undefined) out.push({ v, t: texto(o.t) ?? "" });
  }
  return out;
};

export const unidad = (e: Elemento): string => texto(datos(e).unidad) ?? "";

export function aPlano(e: Elemento, p: PuntoDato): Punto {
  const r = plano(e), [x0, x1] = ejeX(e), y1 = ejeY(e);
  return { x: r.x + ((p.x - x0) / (x1 - x0)) * r.width, y: r.y + r.height - (Math.min(p.y, y1) / y1) * r.height };
}

export function puntoEn(e: Elemento, w: Punto): number | null {
  let mejor: [number, number] | null = null;
  puntos(e).forEach((p, i) => {
    const c = aPlano(e, p);
    const d = Math.hypot(w.x - c.x, w.y - c.y);
    if (d < 60 && (mejor === null || d < mejor[1])) mejor = [i, d];
  });
  return mejor === null ? null : (mejor as [number, number])[0];
}

const redondear = (v: number) => Math.sign(v) * Math.round(Math.abs(v));

function unDecimal(v: number): string {
  const d = v * 10;
  if (Math.abs(d - Math.trunc(d)) === 0.5) {
    const par = Math.trunc(d) % 2 === 0 ? Math.trunc(d) : Math.trunc(d) + Math.sign(d);
    return (par / 10).toFixed(1);
  }
  return v.toFixed(1);
}

export function formato(h: number): string {
  if (h < 1) return `${redondear(h * 60)} min`;
  if (h === redondear(h)) return `${Math.trunc(h)} h`;
  return `${unDecimal(h)} h`;
}
