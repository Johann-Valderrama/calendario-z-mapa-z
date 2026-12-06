import { num, type Elemento } from "../modelo";
import { puntosDe, type Punto, type Rect } from "../lienzo";


const texto = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

export const ruta = (e: Elemento): Punto[] => puntosDe(e.points);
export const ruteo = (e: Elemento): string => texto(e.routing) ?? "ortogonal";

export function controles(e: Elemento, p: readonly Punto[] = ruta(e)): [Punto, Punto] | null {
  if (p.length !== 2 || ruteo(e) !== "curva" || texto(e.curveStyle) !== "ports") return null;
  const d = Math.max(36, Math.min(600, Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) * 0.42));
  const salida = (q: Punto, lado: string): Punto => {
    switch (lado) {
      case "n": return { x: q.x, y: q.y - d };
      case "s": return { x: q.x, y: q.y + d };
      case "w": return { x: q.x - d, y: q.y };
      default: return { x: q.x + d, y: q.y };
    }
  };
  return [salida(p[0], texto(e.fromPort) ?? "s"), salida(p[1], texto(e.toPort) ?? "n")];
}

export function redondeada(e: Elemento, p: readonly Punto[] = ruta(e)): Punto[] | null {
  const radio = num(e.cornerRadius) ?? 0;
  if (!(radio > 0) || p.length <= 2) return null;
  const r: Punto[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    if (!(l1 > 0.001 && l2 > 0.001)) continue;
    const d = Math.min(radio, l1 / 2, l2 / 2);
    const u = { x: b.x + ((a.x - b.x) * d) / l1, y: b.y + ((a.y - b.y) * d) / l1 };
    const v = { x: b.x + ((c.x - b.x) * d) / l2, y: b.y + ((c.y - b.y) * d) / l2 };
    r.push(u);
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, q = 1 - t;
      r.push({ x: q * q * u.x + 2 * q * t * b.x + t * t * v.x, y: q * q * u.y + 2 * q * t * b.y + t * t * v.y });
    }
  }
  r.push(p[p.length - 1]);
  return r;
}

export function punto(e: Elemento, tt: number): Punto {
  const base = ruta(e);
  const p = redondeada(e, base) ?? base;
  if (p.length < 2) return p[0] ?? { x: 0, y: 0 };
  const t = Math.min(1, Math.max(0, tt)), u = 1 - t;
  const c = controles(e, p);
  if (c) {
    const [a, b] = c;
    return {
      x: u * u * u * p[0].x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * p[1].x,
      y: u * u * u * p[0].y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * p[1].y,
    };
  }
  if (ruteo(e) === "curva" && p.length === 2) {
    const q = { x: (p[0].x + p[1].x) / 2, y: p[0].y };
    return { x: u * u * p[0].x + 2 * u * t * q.x + t * t * p[1].x, y: u * u * p[0].y + 2 * u * t * q.y + t * t * p[1].y };
  }
  const largos: number[] = [];
  for (let i = 0; i + 1 < p.length; i++) largos.push(Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y));
  let restante = t * largos.reduce((s, v) => s + v, 0);
  for (let i = 0; i < largos.length; i++) {
    if (restante <= largos[i] && largos[i] > 0) {
      const f = restante / largos[i];
      return { x: p[i].x + (p[i + 1].x - p[i].x) * f, y: p[i].y + (p[i + 1].y - p[i].y) * f };
    }
    restante -= largos[i];
  }
  return p[p.length - 1];
}

export function muestras(e: Elemento): Punto[] {
  const base = ruta(e);
  const r = redondeada(e, base);
  if (r) return r;
  if (ruteo(e) !== "curva" || base.length !== 2) return base;
  const m: Punto[] = [];
  for (let i = 0; i <= 64; i++) m.push(punto(e, i / 64));
  return m;
}

export function trazarCamino(ctx: CanvasRenderingContext2D, e: Elemento): void {
  const base = ruta(e);
  const p = redondeada(e, base) ?? base;
  if (p.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  const c = controles(e, p);
  if (c) ctx.bezierCurveTo(c[0].x, c[0].y, c[1].x, c[1].y, p[1].x, p[1].y);
  else if (ruteo(e) === "curva" && p.length === 2) ctx.quadraticCurveTo((p[0].x + p[1].x) / 2, p[0].y, p[1].x, p[1].y);
  else for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
}

export function cajaCamino(e: Elemento): Rect | null {
  const base = ruta(e);
  const p = redondeada(e, base) ?? base;
  if (p.length === 0) return null;
  const todos: Punto[] = [...p];
  const c = controles(e, p);
  if (c) todos.push(c[0], c[1]);
  else if (ruteo(e) === "curva" && p.length === 2) todos.push({ x: (p[0].x + p[1].x) / 2, y: p[0].y });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of todos) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const interseccion = (a: Rect, b: Rect): number => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};

export function cajaEtiqueta(e: Elemento, ancho: number, alto: number, obstaculos: readonly Rect[]): Rect {
  const pref = Math.min(0.85, Math.max(0.15, num(e.labelPosition) ?? 0.5));
  let mejor: Rect | null = null, mejorPuntaje = Infinity;
  for (const t of [pref, 0.35, 0.65, 0.22, 0.78]) {
    const p = punto(e, t);
    for (const dy of [-(alto / 2 + 10), alto / 2 + 10, 0]) {
      const r: Rect = { x: p.x - ancho / 2, y: p.y + dy - alto / 2, width: ancho, height: alto };
      let area = 0;
      for (const o of obstaculos) area += interseccion(r, { x: o.x - 4, y: o.y - 4, width: o.width + 8, height: o.height + 8 });
      const puntaje = area * 100 + Math.abs(t - pref) * 20 + Math.abs(dy) * 0.01;
      if (mejor === null || puntaje < mejorPuntaje) { mejor = r; mejorPuntaje = puntaje; }
    }
  }
  return mejor!;
}

export const puntaFin = (e: Elemento): string => texto(e.headEnd) ?? (e.arrowEnd === false ? "ninguna" : "flecha");
export const puntaInicio = (e: Elemento): string => texto(e.headStart) ?? "ninguna";
