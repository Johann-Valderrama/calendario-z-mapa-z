import { el, num, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { colorTintaDe, temaDe } from "../tema";
import { caminoTinta, trazarCamino, type OpcionesTinta, type PuntoTinta } from "./motor";

export function puntosDe(e: Elemento): PuntoTinta[] {
  if (!Array.isArray(e.points)) return [];
  return e.points.map((j) => {
    const o = typeof j === "object" && j !== null && !Array.isArray(j) ? j : {};
    return {
      x: num(o.x) ?? 0, y: num(o.y) ?? 0, p: num(o.pressure) ?? 0.5,
      ix: num(o.tiltX) ?? 0, iy: num(o.tiltY) ?? 0, t: num(o.t) ?? -1,
    };
  });
}

export const opcionesDe = (e: Elemento): OpcionesTinta => ({ grosor: num(e.size) ?? 4, marcador: e.highlighter === true });

const TOPE = 512;
const cache = new Map<string, Path2D | null>();

const claveDe = (e: Elemento) => {
  const o = opcionesDe(e);
  return `${el.id(e)}|${num(e.updatedAt) ?? 0}|${o.grosor}|${o.marcador}|${Array.isArray(e.points) ? e.points.length : 0}`;
};

function caminoDe(e: Elemento): Path2D | null {
  const k = claveDe(e);
  const c = cache.get(k);
  if (c !== undefined) return c;
  const cam = caminoTinta(puntosDe(e), opcionesDe(e));
  if (!cam) return null;
  const p = new Path2D();
  trazarCamino(p, cam);
  cache.set(k, p);
  if (cache.size > TOPE) cache.delete(cache.keys().next().value!);
  return p;
}

export function pintarTinta(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const cam = caminoDe(e);
  if (!cam) return;
  if (e.highlighter === true) ctx.globalAlpha *= 0.35;
  ctx.fillStyle = colorTintaDe(e, temaDe(info.tema));
  ctx.translate(el.x(e), el.y(e));
  ctx.fill(cam, "nonzero");
}
