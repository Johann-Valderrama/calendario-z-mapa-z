import { el, type Elemento } from "../modelo";
import { caja, cajaVisual, union, type Rect } from "../lienzo";
import { reruteaTodo } from "../ruteo-conector";

export const SEPARACION_RANGO = 90;
export const SEPARACION_NODO = 46;

const TIPOS_NODO = new Set(["shape", "image", "table", "code", "embed", "text"]);
export const esNodoDeLayout = (e: Elemento): boolean => TIPOS_NODO.has(el.tipo(e));

export type Direccion = "LR" | "TB";
export type Arista = readonly [string, string];

export interface ResultadoAcomodo {
  elementos: Elemento[];
  movidos: number;
  bloqueados: number;
}

export const redondear = (v: number): number => Math.sign(v) * Math.round(Math.abs(v)) + 0;

const vecinos = (id: string, aristas: readonly Arista[]): string[] =>
  aristas.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));

export function rangoTopologico(ids: readonly string[], aristas: readonly Arista[]): Map<string, number> {
  const salientes = new Map<string, string[]>();
  const grado = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const [a, b] of aristas) {
    salientes.set(a, [...(salientes.get(a) ?? []), b]);
    grado.set(b, (grado.get(b) ?? 0) + 1);
  }
  const rango = new Map<string, number>(ids.map((id) => [id, 0]));
  const cola = ids.filter((id) => grado.get(id) === 0);
  if (cola.length === 0 && ids.length > 0) { cola.push(ids[0]); grado.set(ids[0], 0); }
  const vistos = new Set<string>();
  while (cola.length > 0) {
    const n = cola.shift() as string;
    if (vistos.has(n)) continue;
    vistos.add(n);
    for (const m of salientes.get(n) ?? []) {
      rango.set(m, Math.max(rango.get(m) ?? 0, (rango.get(n) ?? 0) + 1));
      grado.set(m, (grado.get(m) ?? 0) - 1);
      if ((grado.get(m) ?? 0) <= 0) cola.push(m);
    }
  }
  for (const id of ids) {
    if (vistos.has(id)) continue;
    const previos = aristas.filter((a) => a[1] === id).map((a) => rango.get(a[0]) ?? 0);
    rango.set(id, (previos.length ? Math.max(...previos) : 0) + 1);
  }
  return rango;
}

export function nodosDe(sel: readonly Elemento[]): { nodos: Elemento[]; bloqueados: number } {
  const nodos = sel.filter(esNodoDeLayout);
  return { nodos, bloqueados: nodos.filter(el.bloqueado).length };
}

export const seOfrece = (sel: readonly Elemento[]): boolean => nodosDe(sel).nodos.length >= 2;

export function acomodar(
  elementos: readonly Elemento[], seleccion: ReadonlySet<string>, direccion: Direccion = "LR",
  huellaDe: (e: Elemento) => Rect = cajaVisual,
): ResultadoAcomodo {
  const sel = elementos.filter((e) => seleccion.has(el.id(e)));
  const bloqueados = sel.filter((e) => esNodoDeLayout(e) && el.bloqueado(e)).length;
  const nodos = sel.filter((e) => esNodoDeLayout(e) && !el.bloqueado(e));
  if (nodos.length < 2) return { elementos: elementos as Elemento[], movidos: 0, bloqueados };
  const ids = nodos.map(el.id);
  const dentro = new Set(ids);

  const aristas: Arista[] = [];
  for (const e of elementos) {
    if (el.tipo(e) !== "connector") continue;
    const a = el.desdeId(e), b = el.hastaId(e);
    if (a !== undefined && b !== undefined && dentro.has(a) && dentro.has(b) && a !== b) aristas.push([a, b]);
  }

  const rango = rangoTopologico(ids, aristas);
  const porRango = new Map<number, string[]>();
  for (const id of ids) { const r = rango.get(id) ?? 0; porRango.set(r, [...(porRango.get(r) ?? []), id]); }
  const posY = new Map(nodos.map((e) => { const c = caja(e); return [el.id(e), c.y + c.height / 2] as const; }));
  const baricentro = (id: string): number => {
    const v = vecinos(id, aristas).flatMap((o) => (posY.has(o) ? [posY.get(o) as number] : []));
    return v.length === 0 ? (posY.get(id) ?? 0) : v.reduce((s, y) => s + y, 0) / v.length;
  };
  for (const [r, lista] of porRango) porRango.set(r, [...lista].sort((a, b) => baricentro(a) - baricentro(b)));

  const huella = new Map(nodos.map((e) => [el.id(e), huellaDe(e)] as const));
  const horizontal = direccion === "LR";
  const destino = new Map<string, { x: number; y: number }>();
  let avance = 0;
  for (const r of [...porRango.keys()].sort((a, b) => a - b)) {
    const lista = porRango.get(r) ?? [];
    const grosor = Math.max(0, ...lista.map((id) => { const v = huella.get(id) as Rect; return horizontal ? v.width : v.height; }));
    let cruce = 0;
    for (const id of lista) {
      const v = huella.get(id) as Rect;
      const centrado = (grosor - (horizontal ? v.width : v.height)) / 2;
      destino.set(id, horizontal ? { x: avance + centrado, y: cruce } : { x: cruce, y: avance + centrado });
      cruce += (horizontal ? v.height : v.width) + SEPARACION_NODO;
    }
    avance += grosor + SEPARACION_RANGO;
  }

  const cajaAntes = nodos.map(caja).reduce(union);
  const ds = [...destino.values()];
  const minX = Math.min(...ds.map((d) => d.x)), minY = Math.min(...ds.map((d) => d.y));
  const maxX = Math.max(...[...destino].map(([id, d]) => d.x + (huella.get(id) as Rect).width));
  const maxY = Math.max(...[...destino].map(([id, d]) => d.y + (huella.get(id) as Rect).height));
  const dx = cajaAntes.x + cajaAntes.width / 2 - (minX + maxX) / 2;
  const dy = cajaAntes.y + cajaAntes.height / 2 - (minY + maxY) / 2;

  let movidos = 0;
  const movido = elementos.map((e) => {
    const d = destino.get(el.id(e)), v = huella.get(el.id(e));
    if (!d || !v) return e;
    const x = redondear(d.x + dx + (el.x(e) - v.x));
    const y = redondear(d.y + dy + (el.y(e) - v.y));
    if (x === el.x(e) && y === el.y(e)) return e;
    movidos += 1;
    return el.tocar(e, { x, y });
  });
  return { elementos: reruteaTodo(movido), movidos, bloqueados };
}
