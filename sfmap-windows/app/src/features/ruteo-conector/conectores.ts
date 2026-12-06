import { el, num, type Elemento, type Json } from "../modelo";
import { caja, cajaVisualBase, igualJson, type Punto } from "../lienzo";
import {
  SALIDA, bocaDelLado, colapsarColineales, ladoElegido, ortogonal, pegarALosBordes, redondear, type Obstaculo,
} from "./ruteo";


const texto = (v: Json | undefined): string | undefined => (typeof v === "string" ? v : undefined);
const ruteo = (e: Elemento): string => texto(e.routing) ?? "ortogonal";
const centroDe = (o: Obstaculo): Punto => ({ x: o.caja.x + o.caja.width / 2, y: o.caja.y + o.caja.height / 2 });

export function obstaculoDe(e: Elemento): Obstaculo {
  const c = caja(e), v = cajaVisualBase(e);
  return { id: el.id(e), caja: c, pieAlto: Math.max(0, v.y + v.height - (c.y + c.height)) };
}

const esObstaculo = (e: Elemento) => { const t = el.tipo(e); return t !== "connector" && t !== "ink" && t !== "frame"; };

interface Contexto { porId: Map<string, Elemento>; obs: Obstaculo[] }
function contexto(elementos: readonly Elemento[]): Contexto {
  const porId = new Map<string, Elemento>();
  for (const e of elementos) { const id = el.id(e); if (!porId.has(id)) porId.set(id, e); }
  return { porId, obs: elementos.filter(esObstaculo).map(obstaculoDe) };
}

export interface OpcionesRuteo {
  rapido?: boolean;
  ahora?: number;
}

function calcular(conn: Elemento, cx: Contexto, rapido: boolean): Punto[] {
  const dId = el.desdeId(conn), hId = el.hastaId(conn);
  const desde = dId === undefined ? undefined : cx.porId.get(dId);
  const hasta = hId === undefined ? undefined : cx.porId.get(hId);
  if (!desde || !hasta) return [];

  const a = obstaculoDe(desde), b = obstaculoDe(hasta);
  const ladoA = ladoElegido(a, centroDe(b), texto(conn.fromPort));
  const ladoB = ladoElegido(b, centroDe(a), texto(conn.toPort));

  const w = Array.isArray(conn.waypoints) ? conn.waypoints : undefined;
  if (w && w.length > 0) {
    const codos = w.map((p): Punto => {
      const o = typeof p === "object" && p !== null && !Array.isArray(p) ? p : {};
      return { x: num(o.x) ?? 0, y: num(o.y) ?? 0 };
    });
    const cruda = [
      bocaDelLado(a, ladoA, 0), bocaDelLado(a, ladoA, SALIDA), ...codos, bocaDelLado(b, ladoB, SALIDA), bocaDelLado(b, ladoB, 0),
    ];
    const eje = ladoA === "n" || ladoA === "s" ? "v" : "h";
    return ruteo(conn) === "ortogonal" ? enAngulosRectos(cruda, eje) : cruda;
  }

  const r = ruteo(conn);
  if (r === "recta" || r === "curva") return [bocaDelLado(a, ladoA, 0), bocaDelLado(b, ladoB, 0)];

  if (!rapido) {
    for (const holgura of [14, 8, 4]) {
      const ruta = ortogonal(a, b, cx.obs, { ladoA, ladoB, holgura });
      if (ruta) return pegarALosBordes(ruta, a, b, ladoA, ladoB);
    }
  }
  return colapsarColineales(enAngulosRectos(
    [bocaDelLado(a, ladoA, 0), bocaDelLado(a, ladoA, SALIDA), bocaDelLado(b, ladoB, SALIDA), bocaDelLado(b, ladoB, 0)],
    ladoA === "n" || ladoA === "s" ? "v" : "h"));
}

const aJson = (pts: readonly Punto[]): Json => pts.map((p) => ({ x: p.x, y: p.y }));

function conRuta(conn: Elemento, pts: readonly Punto[], op: OpcionesRuteo): Elemento {
  const nuevo = aJson(pts);
  return igualJson(conn.points, nuevo) ? conn : el.tocarSinFijar(conn, { points: nuevo }, { ahora: op.ahora });
}

export function rutaDe(conn: Elemento, elementos: readonly Elemento[], op: OpcionesRuteo = {}): Punto[] {
  return calcular(conn, contexto(elementos), op.rapido ?? false);
}

export function rutear(conn: Elemento, elementos: readonly Elemento[], op: OpcionesRuteo = {}): Elemento {
  return conRuta(conn, rutaDe(conn, elementos, op), op);
}

export function enAngulosRectos(pts: readonly Punto[], ejeInicial = "h"): Punto[] {
  if (pts.length < 2) return [...pts];
  const horizontal = ejeInicial === "h";
  const out: Punto[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1], q = pts[i];
    const mismaFila = Math.abs(p.y - q.y) < 0.5, mismaCol = Math.abs(p.x - q.x) < 0.5;
    if (mismaFila || mismaCol) { out.push(q); continue; }
    if (horizontal) {
      const mx = redondear((p.x + q.x) / 2);
      out.push({ x: mx, y: p.y }, { x: mx, y: q.y });
    } else {
      const my = redondear((p.y + q.y) / 2);
      out.push({ x: p.x, y: my }, { x: q.x, y: my });
    }
    out.push(q);
  }
  const limpio: Punto[] = [];
  for (const p of out) {
    const n = limpio.length;
    if (n >= 2) {
      const a = limpio[n - 2], b = limpio[n - 1];
      if ((Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - p.x) < 0.5)
        || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - p.y) < 0.5)) { limpio[n - 1] = p; continue; }
    }
    if (n === 0 || Math.hypot(limpio[n - 1].x - p.x, limpio[n - 1].y - p.y) > 0.5) limpio.push(p);
  }
  return limpio;
}

const tocaMovidos = (e: Elemento, movidos: ReadonlySet<string>) =>
  movidos.has(el.desdeId(e) ?? "") || movidos.has(el.hastaId(e) ?? "");

export function rerutear(elementos: readonly Elemento[], movidos: Iterable<string>, op: OpcionesRuteo = {}): Elemento[] {
  const m = new Set(movidos), cx = contexto(elementos), rapido = op.rapido ?? false;
  return elementos.map((e) => (el.tipo(e) === "connector" && tocaMovidos(e, m) ? conRuta(e, calcular(e, cx, rapido), op) : e));
}

export function reruteaTodo(elementos: readonly Elemento[], op: OpcionesRuteo = {}): Elemento[] {
  const cx = contexto(elementos), rapido = op.rapido ?? false;
  return elementos.map((e) => (el.tipo(e) === "connector" ? conRuta(e, calcular(e, cx, rapido), op) : e));
}

export function reencaminarAfectados(elementos: readonly Elemento[], movidos: Iterable<string>, op: OpcionesRuteo = {}): Elemento[] {
  const antes = new Set(elementos);
  return rerutear(elementos, movidos, op).filter((e) => !antes.has(e));
}

export function reencaminarTodo(elementos: readonly Elemento[], op: OpcionesRuteo = {}): Elemento[] {
  const antes = new Set(elementos);
  return reruteaTodo(elementos, op).filter((e) => !antes.has(e));
}

export function huerfanos(elementos: readonly Elemento[]): Set<string> {
  const ids = new Set(elementos.map(el.id));
  return new Set(elementos
    .filter((e) => el.tipo(e) === "connector" && (!ids.has(el.desdeId(e) ?? "") || !ids.has(el.hastaId(e) ?? "")))
    .map(el.id));
}
