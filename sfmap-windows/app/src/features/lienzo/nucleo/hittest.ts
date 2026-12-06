import { el, num, type Elemento } from "../../modelo";
import {
  aLocal, caja, cajaVisualBase, centro, contiene, dentroFigura, distanciaASegmento, inflar, puntosDe,
  type Punto, type Rect,
} from "./geometria";
import { pintorDe } from "./registro";


export const AGARRE_PX = 6;
const TINTA_ANCHO_MAX = 1.26;

export interface OpcionesHit {
  tolerancia?: number;
  excluir?: (e: Elemento) => boolean;
}

export const cajaVisual = (e: Elemento): Rect => pintorDe(el.tipo(e))?.cajaVisual?.(e) ?? cajaVisualBase(e);

function cercaDePolilinea(p: Punto, pts: Punto[], radio: number): boolean {
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= radio;
  for (let i = 0; i + 1 < pts.length; i++) if (distanciaASegmento(p, pts[i], pts[i + 1]) <= radio) return true;
  return false;
}

export function contieneBase(e: Elemento, p: Punto, tol: number): boolean {
  const t = el.tipo(e);
  if (t === "connector") return cercaDePolilinea(p, puntosDe(e.points), tol);
  if (t === "ink") {
    const grosor = Math.max(0.5, num(e.size) ?? 4);
    const d = grosor * (e.highlighter === true ? 1 : 1.25);
    return cercaDePolilinea(p, puntosDe(e.points, el.x(e), el.y(e)), tol + d * 0.5 * TINTA_ANCHO_MAX);
  }
  const b = caja(e);
  if (!contiene(inflar(b, tol), p)) return false;
  if (t === "shape") return dentroFigura(el.figura(e), b, p) || dentroFigura(el.figura(e), inflar(b, tol), p);
  return true;
}

export function tocaElemento(e: Elemento, pMundo: Punto, zoom: number, tolPx = AGARRE_PX): boolean {
  const tol = tolPx / zoom;
  const p = aLocal(e, pMundo);
  const f = pintorDe(el.tipo(e))?.contiene;
  return f ? f(e, p, tol) : contieneBase(e, p, tol);
}

export function porZDescendente(els: readonly Elemento[]): Elemento[] {
  return els.map((e, i) => ({ e, i, z: el.z(e) })).sort((a, b) => b.z - a.z || a.i - b.i).map((x) => x.e);
}

export function elegir(els: readonly Elemento[], pMundo: Punto, zoom: number, op: OpcionesHit = {}): Elemento | null {
  for (const e of porZDescendente(els)) {
    if (op.excluir?.(e)) continue;
    if (tocaElemento(e, pMundo, zoom, op.tolerancia ?? AGARRE_PX)) return e;
  }
  return null;
}

export function elegirTodos(els: readonly Elemento[], pMundo: Punto, zoom: number, op: OpcionesHit = {}): Elemento[] {
  return porZDescendente(els).filter((e) => !op.excluir?.(e) && tocaElemento(e, pMundo, zoom, op.tolerancia ?? AGARRE_PX));
}

export function conCentroEn(els: readonly Elemento[], r: Rect): Elemento[] {
  return els.filter((e) => contiene(r, centro(cajaVisual(e))));
}
