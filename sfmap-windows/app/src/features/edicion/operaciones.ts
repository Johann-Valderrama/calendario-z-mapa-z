import { crear, el, type Elemento } from "../modelo";
import { huerfanos, reruteaTodo } from "../ruteo-conector";
import { juntar, NOMBRE_MOVIMIENTO, reordenar, type Movimiento } from "./orden";

export type Seleccion = ReadonlySet<string>;

const grupoDe = (e: Elemento): string | undefined => (typeof e.groupId === "string" ? e.groupId : undefined);
const idsOrdenadosPorZ = (els: readonly Elemento[]) => [...els].sort((a, b) => el.z(a) - el.z(b)).map(el.id);

export function borrar(els: readonly Elemento[], sel: Seleccion): Elemento[] {
  if (sel.size === 0) return els.slice();
  const fuera = new Set(els.filter((e) => sel.has(el.id(e)) && !el.bloqueado(e)).map(el.id));
  let out = els.filter((e) => !fuera.has(el.id(e)));
  const h = huerfanos(out);
  if (h.size) out = out.filter((e) => !h.has(el.id(e)));
  return out;
}

export const conIdYz = (e: Elemento, id: string, z: number): Elemento => ({ ...e, id, zIndex: z }) as Elemento;

export function agrupar(els: readonly Elemento[], sel: Seleccion): Elemento[] {
  if (sel.size < 2) return els.slice();
  const g = crear.nuevoId("g");
  const orden = juntar(idsOrdenadosPorZ(els), sel);
  const z = orden ? new Map(orden.map((id, i) => [id, i])) : null;
  return els.map((e) => {
    let r = e;
    if (sel.has(el.id(e))) r = el.tocarSinFijar(r, { groupId: g });
    const nz = z?.get(el.id(e));
    if (nz !== undefined && nz !== el.z(r)) r = el.tocar(r, { zIndex: nz });
    return r;
  });
}

export function desagrupar(els: readonly Elemento[], sel: Seleccion): Elemento[] {
  const grupos = new Set(els.filter((e) => sel.has(el.id(e))).map(grupoDe).filter((g): g is string => g !== undefined));
  if (grupos.size === 0) return els.slice();
  return els.map((e) => {
    const g = grupoDe(e);
    return g !== undefined && grupos.has(g) ? el.tocarSinFijar(e, { groupId: undefined }) : e;
  });
}

export function alternarCandado(els: readonly Elemento[], sel: Seleccion): { els: Elemento[]; etiqueta: string } | null {
  if (sel.size === 0) return null;
  const bloquear = !els.some((e) => sel.has(el.id(e)) && el.bloqueado(e));
  return { els: els.map((e) => (sel.has(el.id(e)) ? el.tocarSinFijar(e, { locked: bloquear }) : e)), etiqueta: bloquear ? "bloquear" : "desbloquear" };
}

export function ordenarZ(els: readonly Elemento[], sel: Seleccion, mov: Movimiento): { els: Elemento[]; etiqueta: string } | null {
  if (sel.size === 0) return null;
  const nuevo = reordenar(idsOrdenadosPorZ(els), sel, mov);
  if (!nuevo) return null;
  const z = new Map(nuevo.map((id, i) => [id, i]));
  return {
    etiqueta: NOMBRE_MOVIMIENTO[mov],
    els: els.map((e) => {
      const nz = z.get(el.id(e));
      return nz !== undefined && nz !== el.z(e) ? el.tocar(e, { zIndex: nz }) : e;
    }),
  };
}


export type EjeAlinear = "izquierda" | "centro-h" | "derecha" | "arriba" | "centro-v" | "abajo";
type Deltas = Map<string, { dx: number; dy: number }>;

const caja = (e: Elemento) => ({ x: el.x(e), y: el.y(e), w: el.ancho(e), h: el.alto(e) });

export function deltasAlinear(els: readonly Elemento[], sel: Seleccion, eje: EjeAlinear): Deltas | null {
  const cs = els.filter((e) => sel.has(el.id(e)));
  if (cs.length < 2) return null;
  const minX = Math.min(...cs.map((e) => caja(e).x)), maxX = Math.max(...cs.map((e) => caja(e).x + caja(e).w));
  const minY = Math.min(...cs.map((e) => caja(e).y)), maxY = Math.max(...cs.map((e) => caja(e).y + caja(e).h));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const out: Deltas = new Map();
  for (const c of cs) {
    const b = caja(c);
    let dx = 0, dy = 0;
    switch (eje) {
      case "izquierda": dx = minX - b.x; break;
      case "derecha": dx = maxX - (b.x + b.w); break;
      case "centro-h": dx = cx - (b.x + b.w / 2); break;
      case "arriba": dy = minY - b.y; break;
      case "abajo": dy = maxY - (b.y + b.h); break;
      default: dy = cy - (b.y + b.h / 2);
    }
    out.set(el.id(c), { dx, dy });
  }
  return out;
}

export function deltasDistribuir(els: readonly Elemento[], sel: Seleccion, horizontal: boolean): Deltas | null {
  const cs = els.filter((e) => sel.has(el.id(e)));
  if (cs.length < 3) return null;
  const orden = [...cs].sort((a, b) => (horizontal ? caja(a).x - caja(b).x : caja(a).y - caja(b).y));
  const ini = horizontal ? caja(orden[0]).x : caja(orden[0]).y;
  const ult = caja(orden[orden.length - 1]);
  const fin = horizontal ? ult.x + ult.w : ult.y + ult.h;
  const ocupado = orden.reduce((s, e) => s + (horizontal ? caja(e).w : caja(e).h), 0);
  const hueco = (fin - ini - ocupado) / (orden.length - 1);
  const out: Deltas = new Map();
  let cursor = ini;
  for (const c of orden) {
    const b = caja(c);
    const d = cursor - (horizontal ? b.x : b.y);
    out.set(el.id(c), horizontal ? { dx: d, dy: 0 } : { dx: 0, dy: d });
    cursor += (horizontal ? b.w : b.h) + hueco;
  }
  return out;
}

export function aplicarDeltas(els: readonly Elemento[], deltas: Deltas | null): Elemento[] {
  if (!deltas) return els.slice();
  const movidos = els.map((e) => {
    const d = deltas.get(el.id(e));
    if (!d || el.bloqueado(e) || (d.dx === 0 && d.dy === 0)) return e;
    return el.mover(e, d.dx, d.dy);
  });
  return reruteaTodo(movidos);
}


export function pegarElementos(els: readonly Elemento[], crudos: readonly Elemento[], destino: { x: number; y: number }): { els: Elemento[]; nuevos: string[] } {
  const mapa = new Map<string, string>();
  let z = 0;
  for (const e of els) z = Math.max(z, el.z(e));
  z += 1;
  let copias = crudos.map((v, i) => {
    const nuevoId = crear.nuevoId(el.tipo(v));
    mapa.set(el.id(v), nuevoId);
    return conIdYz(v, nuevoId, z + i);
  });
  const cajas = copias.filter((c) => el.tipo(c) !== "connector").map(caja);
  if (cajas.length) {
    const x0 = Math.min(...cajas.map((b) => b.x)), y0 = Math.min(...cajas.map((b) => b.y));
    const x1 = Math.max(...cajas.map((b) => b.x + b.w)), y1 = Math.max(...cajas.map((b) => b.y + b.h));
    const dx = destino.x - (x0 + x1) / 2, dy = destino.y - (y0 + y1) / 2;
    copias = copias.map((c) => (el.tipo(c) === "connector" ? c : el.mover(c, dx, dy)));
  }
  copias = copias.flatMap((c) => {
    if (el.tipo(c) !== "connector") return [c];
    const a = el.desdeId(c), b = el.hastaId(c);
    const na = a === undefined ? undefined : mapa.get(a), nb = b === undefined ? undefined : mapa.get(b);
    return na === undefined || nb === undefined ? [] : [{ ...c, fromId: na, toId: nb } as Elemento];
  });
  return { els: reruteaTodo([...els, ...copias]), nuevos: copias.map(el.id) };
}
