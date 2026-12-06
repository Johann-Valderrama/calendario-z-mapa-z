import { caja, cajaVisual, elegir, inflar, contiene, porZDescendente, type Punto, type Rect } from "../lienzo";
import { crear, el, type Elemento } from "../modelo";
import { aceptaPuertos, type Guia } from "../superposiciones";


const GRADO = Math.PI / 180;

export function ajustarAngulo(rad: number, shift: boolean): number {
  if (shift) return Math.round(rad / (15 * GRADO)) * (15 * GRADO);
  const cuarto = Math.PI / 2;
  const cerca = Math.round(rad / cuarto) * cuarto;
  return Math.abs(rad - cerca) <= 5 * GRADO ? cerca : rad;
}

export const anguloHacia = (c: Punto, p: Punto): number => Math.atan2(p.y - c.y, p.x - c.x) + Math.PI / 2;

export function cursorDeManija(h: string): string {
  switch (h) {
    case "nw": case "se": return "nwse-resize";
    case "ne": case "sw": return "nesw-resize";
    case "n": case "s": return "ns-resize";
    case "e": case "w": return "ew-resize";
    default: return "crosshair";
  }
}

export function redimensionar(original: Rect, h: string, d: Punto, proporcional: boolean): Rect {
  let x = original.x, y = original.y, w = original.width, hh = original.height;
  const oeste = h === "nw" || h === "w" || h === "sw";
  const este = h === "ne" || h === "e" || h === "se";
  const norte = h === "nw" || h === "n" || h === "ne";
  const sur = h === "sw" || h === "s" || h === "se";
  if (oeste) { x += d.x; w -= d.x; }
  if (este) w += d.x;
  if (norte) { y += d.y; hh -= d.y; }
  if (sur) hh += d.y;
  if (proporcional && original.width > 0 && original.height > 0) {
    const aspecto = original.width / original.height;
    if (Math.abs(d.x) > Math.abs(d.y)) {
      const nuevoAlto = w / aspecto;
      if (norte) y += hh - nuevoAlto;
      hh = nuevoAlto;
    } else {
      const nuevoAncho = hh * aspecto;
      if (oeste) x += w - nuevoAncho;
      w = nuevoAncho;
    }
  }
  if (w < 0) { x += w; w = -w; }
  if (hh < 0) { y += hh; hh = -hh; }
  return { x, y, width: Math.max(8, w), height: Math.max(8, hh) };
}

export function cajaProporcional(antes: Rect, vieja: Rect, nueva: Rect): Rect {
  const sx = vieja.width > 0 ? nueva.width / vieja.width : 1;
  const sy = vieja.height > 0 ? nueva.height / vieja.height : 1;
  return {
    x: nueva.x + (antes.x - vieja.x) * sx, y: nueva.y + (antes.y - vieja.y) * sy,
    width: Math.max(8, antes.width * sx), height: Math.max(8, antes.height * sy),
  };
}


export const IMAN_PX = 7;
export interface Iman { dx: number; dy: number; guias: Guia[] }

export function imantar(movida: Rect, otros: readonly Elemento[], zoom: number, ignorar: ReadonlySet<string>): Iman {
  const radio = IMAN_PX / zoom;
  const cajas = otros.filter((e) => !ignorar.has(el.id(e)) && el.tipo(e) !== "connector").map(caja);
  const refX = (c: Rect) => [c.x, c.x + c.width / 2, c.x + c.width];
  const refY = (c: Rect) => [c.y, c.y + c.height / 2, c.y + c.height];
  let mx: { d: number; v: number; o: Rect } | null = null;
  let my: { d: number; v: number; o: Rect } | null = null;
  for (const o of cajas) {
    for (const rx of refX(o)) for (const m of refX(movida)) {
      const d = rx - m;
      if (Math.abs(d) <= radio && (mx === null || Math.abs(d) < Math.abs(mx.d))) mx = { d, v: rx, o };
    }
    for (const ry of refY(o)) for (const m of refY(movida)) {
      const d = ry - m;
      if (Math.abs(d) <= radio && (my === null || Math.abs(d) < Math.abs(my.d))) my = { d, v: ry, o };
    }
  }
  const guias: Guia[] = [];
  if (mx) guias.push({ eje: "x", valor: mx.v,
    desde: Math.min(movida.y, mx.o.y) - 16, hasta: Math.max(movida.y + movida.height, mx.o.y + mx.o.height) + 16 });
  if (my) guias.push({ eje: "y", valor: my.v,
    desde: Math.min(movida.x, my.o.x) - 16, hasta: Math.max(movida.x + movida.width, my.o.x + my.o.width) + 16 });
  return { dx: mx?.d ?? 0, dy: my?.d ?? 0, guias };
}


export function candidatoConexion(els: readonly Elemento[], p: Punto, zoom: number, excluir: string): Elemento | null {
  const exacto = elegir(els, p, zoom);
  if (exacto && el.id(exacto) !== excluir && aceptaPuertos(exacto)) return exacto;
  const margen = 20 / zoom;
  return porZDescendente(els).find((e) => el.id(e) !== excluir && aceptaPuertos(e) && contiene(inflar(cajaVisual(e), margen), p)) ?? null;
}

export function cajaFantasma(origen: Rect, p: Punto): Rect {
  const w = Math.max(80, origen.width), h = Math.max(56, origen.height), iman = 28;
  const mx = origen.x + origen.width / 2, my = origen.y + origen.height / 2;
  const cx = Math.abs(p.x - mx) < iman ? mx : p.x;
  const cy = Math.abs(p.y - my) < iman ? my : p.y;
  return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
}

export function cajaEnDireccion(origen: Rect, puerto: string | null | undefined): Rect {
  const w = Math.max(80, origen.width), h = Math.max(56, origen.height), S = crear.SALTO;
  const mx = origen.x + origen.width / 2, my = origen.y + origen.height / 2;
  switch (puerto ?? "e") {
    case "n": return { x: mx - w / 2, y: origen.y - S - h, width: w, height: h };
    case "s": return { x: mx - w / 2, y: origen.y + origen.height + S, width: w, height: h };
    case "w": return { x: origen.x - S - w, y: my - h / 2, width: w, height: h };
    default: return { x: origen.x + origen.width + S, y: my - h / 2, width: w, height: h };
  }
}

export const opuesto = (lado: string | null | undefined): string | undefined =>
  lado === "e" ? "w" : lado === "w" ? "e" : lado === "n" ? "s" : lado === "s" ? "n" : undefined;


export function expandirSeleccion(els: readonly Elemento[], ids: Iterable<string>): Set<string> {
  const out = new Set(ids);
  const grupos = new Set<string>();
  for (const e of els) if (out.has(el.id(e)) && typeof e.groupId === "string") grupos.add(e.groupId);
  if (grupos.size === 0) return out;
  for (const e of els) if (typeof e.groupId === "string" && grupos.has(e.groupId)) out.add(el.id(e));
  return out;
}

export const normalizarRect = (a: Punto, b: Punto): Rect =>
  ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) });

export const dentroDeMarco = (els: readonly Elemento[], r: Rect): string[] =>
  els.filter((e) => { const c = caja(e); return contiene(r, { x: c.x + c.width / 2, y: c.y + c.height / 2 }); }).map(el.id);
