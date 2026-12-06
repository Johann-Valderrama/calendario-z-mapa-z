import { bool, con, esObjeto, lista, num, objeto, texto, type Json, type JsonObjeto } from "./json";
import type { Elemento, EstiloTexto, ParteTexto } from "./tipos";


export const id = (e: Elemento) => texto(e.id) ?? "";
export const tipo = (e: Elemento) => texto(e.type) ?? "?";
export const x = (e: Elemento) => num(e.x) ?? 0;
export const y = (e: Elemento) => num(e.y) ?? 0;
export const ancho = (e: Elemento) => num(e.width) ?? 0;
export const alto = (e: Elemento) => num(e.height) ?? 0;
export const giro = (e: Elemento) => num(e.rotation) ?? 0;
export const z = (e: Elemento) => num(e.zIndex) ?? 0;
export const opacidad = (e: Elemento) => num(e.opacity) ?? 1;
export const bloqueado = (e: Elemento) => bool(e.locked) ?? false;
export const rol = (e: Elemento) => texto(e.role) ?? "card";
export const figura = (e: Elemento) => texto(e.shape) ?? "rect";
export const compilado = (e: Elemento) => e.origin !== undefined;
export const textoLibre = (e: Elemento) => (tipo(e) === "text" ? texto(e.text) : undefined);
export const lineas = (e: Elemento) => (lista(e.lines) ?? []).filter((l): l is string => typeof l === "string");
export const titulo = (e: Elemento) => texto(e.title);
export const etiqueta = (e: Elemento) => texto(e.label);
export const desdeId = (e: Elemento) => texto(e.fromId);
export const hastaId = (e: Elemento) => texto(e.toId);
export const colorTinta = (e: Elemento) => (tipo(e) === "ink" ? texto(e.color) : undefined);
export function colorElegido(e: Elemento): JsonObjeto | undefined {
  const c = objeto(e.color);
  return c && bool(c.explicit) === true ? c : undefined;
}


export interface OpcionesTocar {
  ahora?: number;
}

function validarParche(parche: Record<string, Json | undefined>) {
  for (const [k, v] of Object.entries(parche)) {
    if (typeof v === "number" && !Number.isFinite(v)) {
      throw new Error(`"${k}" recibio ${v}: el formato solo admite numeros finitos.`);
    }
  }
}

export function tocar(e: Elemento, parche: Record<string, Json | undefined>, op: OpcionesTocar = {}): Elemento {
  validarParche(parche);
  const p: Record<string, Json | undefined> = { ...parche, updatedAt: op.ahora ?? Date.now() };
  const o = objeto(e.origin);
  if (o && (bool(o.pinned) ?? false) === false) p.origin = { ...o, pinned: true };
  return con(e, p) as Elemento;
}

export function tocarSinFijar(e: Elemento, parche: Record<string, Json | undefined>, op: OpcionesTocar = {}): Elemento {
  validarParche(parche);
  return con(e, { ...parche, updatedAt: op.ahora ?? Date.now() }) as Elemento;
}


export const mover = (e: Elemento, dx: number, dy: number, op?: OpcionesTocar) =>
  tocar(e, { x: x(e) + dx, y: y(e) + dy }, op);

export function ponerCaja(e: Elemento, r: { x: number; y: number; width: number; height: number }, op?: OpcionesTocar): Elemento {
  if (tipo(e) === "ink") {
    const bw = ancho(e), bh = alto(e);
    if (!(bw > 0 && bh > 0)) return e;
    const sx = r.width / bw, sy = r.height / bh;
    const pts = (lista(e.points) ?? []).map((p) =>
      esObjeto(p) ? con(p, { x: (num(p.x) ?? 0) * sx, y: (num(p.y) ?? 0) * sy }) : p);
    return tocar(e, { x: r.x, y: r.y, points: pts, size: (num(e.size) ?? 4) * Math.min(sx, sy) }, op);
  }
  return tocar(e, { x: r.x, y: r.y, width: Math.max(8, r.width), height: Math.max(8, r.height) }, op);
}

export const ponerGiro = (e: Elemento, rad: number, op?: OpcionesTocar) => tocar(e, { rotation: rad }, op);

export function ponerColor(e: Elemento, campos: Record<string, string | null>, op?: OpcionesTocar): Elemento {
  if (tipo(e) === "ink") {
    throw new Error("En un elemento ink `color` es una cadena: usa ponerColorTinta(e, '#RRGGBB').");
  }
  const mezcla: JsonObjeto = { ...(objeto(e.color) ?? {}) };
  for (const [k, v] of Object.entries(campos)) {
    if (v === null) delete mezcla[k];
    else mezcla[k] = v;
  }
  const quedan = Object.keys(mezcla).filter((k) => k !== "explicit");
  if (quedan.length === 0) return tocar(e, { color: undefined }, op);
  mezcla.explicit = true;
  return tocar(e, { color: mezcla }, op);
}

export function ponerColorTinta(e: Elemento, hex: string | null, op?: OpcionesTocar): Elemento {
  if (tipo(e) !== "ink") throw new Error("ponerColorTinta es solo para ink; en los demas tipos usa ponerColor.");
  return tocar(e, { color: hex ?? undefined }, op);
}

export function ponerTrazo(e: Elemento, t: { style?: string; width?: number; radius?: number }, op?: OpcionesTocar): Elemento {
  const mezcla: JsonObjeto = { ...(objeto(e.trazo) ?? {}) };
  if (t.style !== undefined) mezcla.style = t.style;
  if (t.width !== undefined) mezcla.width = t.width;
  if (t.radius !== undefined) mezcla.radius = t.radius;
  mezcla.explicit = true;
  return tocar(e, { trazo: mezcla }, op);
}

export const poner = (e: Elemento, clave: string, v: Json | undefined, op?: OpcionesTocar) =>
  tocar(e, { [clave]: v }, op);

export function ponerTextoLibre(e: Elemento, valor: string, lineasCortadas: string[], op?: OpcionesTocar): Elemento {
  if (tipo(e) !== "text") throw new Error("ponerTextoLibre es para type 'text'; una figura usa ponerPartesTexto.");
  return tocar(e, { text: valor, lines: lineasCortadas }, op);
}

export function ponerPartesTexto(e: Elemento, partes: (ParteTexto | JsonObjeto)[], op?: OpcionesTocar): Elemento {
  if (tipo(e) !== "shape") throw new Error("ponerPartesTexto es para type 'shape'.");
  return tocar(e, { text: partes as Json[] }, op);
}

export const ponerTitulo = (e: Elemento, t: string, op?: OpcionesTocar) => tocar(e, { title: t }, op);
export const ponerEtiqueta = (e: Elemento, t: string | null, op?: OpcionesTocar) =>
  tocar(e, { label: t ?? undefined }, op);

export function estiloJson(s: Partial<EstiloTexto> & { italic?: boolean; underline?: boolean; strike?: boolean }): JsonObjeto {
  const o: JsonObjeto = { family: s.family ?? "montserrat", weight: s.weight ?? 500, size: s.size ?? 16 };
  if (s.lineHeight !== undefined) o.lineHeight = s.lineHeight;
  if (s.letterSpacing !== undefined) o.letterSpacing = s.letterSpacing;
  if (s.italic) o.italic = true;
  if (s.underline) o.underline = true;
  if (s.strike) o.strike = true;
  return o;
}
