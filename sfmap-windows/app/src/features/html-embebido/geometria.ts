import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { rutaHtmlLocal } from "../pintor-extra";

export const ANCHO_LOGICO = 1440;
export const CABECERA = 48;

export interface Vista { x: number; y: number; zoom: number; ancho: number; alto: number }

export const rutaEmbed = (e: Elemento): string | undefined => rutaHtmlLocal(e);

export function marco(caja: Rect, v: Vista): Rect {
  return {
    x: (caja.x - v.x) * v.zoom + v.ancho / 2,
    y: (caja.y - v.y) * v.zoom + v.alto / 2,
    width: caja.width * v.zoom,
    height: caja.height * v.zoom,
  };
}

export const cajaDe = (e: Elemento): Rect => ({ x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) });

export function enVista(r: Rect, v: Vista): boolean {
  return r.width > 0 && r.height > 0 && r.x < v.ancho && r.x + r.width > 0 && r.y < v.alto && r.y + r.height > 0;
}

export const altoLogico = (e: Elemento): number => ANCHO_LOGICO * el.alto(e) / Math.max(1, el.ancho(e));

export function elegirEmbed(elementos: readonly Elemento[], v: Vista, actual: string | null, preferido?: string): Elemento | undefined {
  const candidatos = elementos.filter((e) => rutaEmbed(e) !== undefined);
  const visible = (e: Elemento) => enVista(marco(cajaDe(e), v), v);
  return candidatos.find((e) => el.id(e) === preferido)
    ?? candidatos.find((e) => el.id(e) === actual && visible(e))
    ?? candidatos.find(visible);
}

export function ligaDesdeHtml(href: string, origenDoc: string, carpetaToken: string, carpetaRelativa: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.origin === origenDoc || `${u.protocol}//${u.host}` === origenDoc) {
    const prefijo = `/${carpetaToken}/`;
    if (!u.pathname.startsWith(prefijo)) return null;
    let resto: string;
    try { resto = decodeURIComponent(u.pathname.slice(prefijo.length)); } catch { return null; }
    if (!/\.(md|html?)$/i.test(resto)) return null;
    const base = carpetaRelativa === "" ? "" : `${carpetaRelativa}/`;
    return `doc:${base}${resto}${u.hash}`;
  }
  return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
}
