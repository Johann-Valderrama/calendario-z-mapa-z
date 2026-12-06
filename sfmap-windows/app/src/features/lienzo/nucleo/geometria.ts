import { el, num, type Elemento, type Json } from "../../modelo";


export interface Punto { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }

export const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
export const centro = (r: Rect): Punto => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
export const inflar = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, width: r.width + 2 * d, height: r.height + 2 * d });
export const contiene = (r: Rect, p: Punto): boolean =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
export function intersecta(a: Rect, b: Rect): boolean {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
export function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}
export function unionDe(rs: Iterable<Rect>): Rect | null {
  let r: Rect | null = null;
  for (const x of rs) r = r ? union(r, x) : x;
  return r;
}

export const caja = (e: Elemento): Rect => rect(el.x(e), el.y(e), el.ancho(e), el.alto(e));

export function cajaVisualBase(e: Elemento): Rect {
  let r = caja(e);
  if (el.tipo(e) !== "shape" || !Array.isArray(e.text)) return r;
  for (const p of e.text) {
    if (typeof p !== "object" || p === null || Array.isArray(p)) continue;
    const n = (k: string) => (typeof p[k] === "number" ? (p[k] as number) : 0);
    r = union(r, rect(el.x(e) + n("x"), el.y(e) + n("y"), n("width"), n("height")));
  }
  return r;
}


export function contornoFigura(figura: string, r: Rect): Punto[] | null {
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const minX = r.x, maxX = r.x + r.width, minY = r.y, maxY = r.y + r.height;
  switch (figura) {
    case "triangle":
      return [{ x: cx, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];
    case "diamond":
      return [{ x: cx, y: minY }, { x: maxX, y: cy }, { x: cx, y: maxY }, { x: minX, y: cy }];
    case "hexagon": {
      const c = Math.min(r.width * 0.22, r.height * 0.5);
      return [{ x: minX + c, y: minY }, { x: maxX - c, y: minY }, { x: maxX, y: cy },
        { x: maxX - c, y: maxY }, { x: minX + c, y: maxY }, { x: minX, y: cy }];
    }
    case "arrow": {
      const pw = Math.min(r.width * 0.38, r.height * 0.9), cb = r.height * 0.24;
      return [{ x: minX, y: minY + cb }, { x: maxX - pw, y: minY + cb }, { x: maxX - pw, y: minY },
        { x: maxX, y: cy }, { x: maxX - pw, y: maxY }, { x: maxX - pw, y: maxY - cb }, { x: minX, y: maxY - cb }];
    }
    case "star": {
      const rx = r.width / 2, ry = r.height / 2;
      return Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI * i) / 5 - Math.PI / 2, f = i % 2 === 0 ? 1 : 0.42;
        return { x: cx + Math.cos(a) * rx * f, y: cy + Math.sin(a) * ry * f };
      });
    }
    default:
      return null;
  }
}

export function dentroFigura(figura: string, r: Rect, p: Punto): boolean {
  if (figura === "ellipse") {
    const rx = r.width / 2, ry = r.height / 2;
    if (!(rx > 0 && ry > 0)) return false;
    const dx = (p.x - (r.x + rx)) / rx, dy = (p.y - (r.y + ry)) / ry;
    return dx * dx + dy * dy <= 1;
  }
  const pts = contornoFigura(figura, r);
  if (!pts) return contiene(r, p);
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const yi = pts[i].y, yj = pts[j].y;
    if (yi > p.y !== yj > p.y) {
      const corte = ((pts[j].x - pts[i].x) * (p.y - yi)) / (yj - yi) + pts[i].x;
      if (p.x < corte) dentro = !dentro;
    }
  }
  return dentro;
}


export const estaGirado = (e: Elemento) => Math.abs(el.giro(e)) > 1e-4;

function rotar(c: Punto, p: Punto, a: number): Punto {
  const co = Math.cos(a), si = Math.sin(a), dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * co - dy * si, y: c.y + dx * si + dy * co };
}
export const aLocal = (e: Elemento, p: Punto): Punto => (estaGirado(e) ? rotar(centro(caja(e)), p, -el.giro(e)) : p);
export const aMundoDe = (e: Elemento, p: Punto): Punto => (estaGirado(e) ? rotar(centro(caja(e)), p, el.giro(e)) : p);

export function cajaConGiro(e: Elemento, r: Rect): Rect {
  if (el.giro(e) === 0) return r;
  const d = Math.hypot(r.width, r.height), c = centro(r);
  return rect(c.x - d / 2, c.y - d / 2, d, d);
}

export function puntosDe(v: unknown, ox = 0, oy = 0): Punto[] {
  if (!Array.isArray(v)) return [];
  const r: Punto[] = [];
  for (const p of v) {
    if (typeof p !== "object" || p === null || Array.isArray(p)) continue;
    const o = p as Record<string, Json>;
    const x = num(o.x), y = num(o.y);
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) r.push({ x: ox + x, y: oy + y });
  }
  return r;
}

export function cajaDePuntos(v: unknown, ox = 0, oy = 0): Rect | null {
  const pts = puntosDe(v, ox, oy);
  if (pts.length === 0) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return rect(x0, y0, x1 - x0, y1 - y0);
}

export function distanciaASegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
