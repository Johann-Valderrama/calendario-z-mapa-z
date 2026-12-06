import { el, num, type Elemento, type Json, type JsonObjeto } from "../modelo";


const texto = (v: Json | undefined) => (typeof v === "string" ? v : undefined);
const bool = (v: Json | undefined) => (typeof v === "boolean" ? v : undefined);
const obj = (v: Json | undefined): JsonObjeto | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? v : undefined;
const lista = (v: Json | undefined) => (Array.isArray(v) ? v : undefined);

export const fijado = (e: Elemento) => bool(obj(e.origin)?.pinned) ?? false;
export const grupo = (e: Elemento) => texto(e.groupId);
export const enlace = (e: Elemento) => texto(e.link);
export const tinte = (e: Elemento) => texto(e.tint) ?? "neutro";
export const ruteo = (e: Elemento) => texto(e.routing) ?? "ortogonal";
export const claseArista = (e: Elemento) => texto(e.kind) ?? "flujo";
export const puntaFin = (e: Elemento) => texto(e.headEnd) ?? ((bool(e.arrowEnd) ?? true) ? "flecha" : "ninguna");
export const puntaInicio = (e: Elemento) => texto(e.headStart) ?? "ninguna";
export const grosorTinta = (e: Elemento) => num(e.size) ?? 4;
export const etiquetaConector = (e: Elemento) => texto(e.label);
export const anclajeFijo = (e: Elemento) => e.fromPort !== undefined || e.toPort !== undefined;
export const recortaSeccion = (e: Elemento) => bool(e.clip) ?? false;

const colorExplicito = (e: Elemento) => obj(e.color) && bool(obj(e.color)!.explicit) === true ? obj(e.color)! : undefined;
export const relleno = (e: Elemento) => texto(colorExplicito(e)?.fill);
export const contorno = (e: Elemento) => texto(colorExplicito(e)?.stroke);
export const colorTexto = (e: Elemento) => texto(colorExplicito(e)?.text);
export const resaltado = (e: Elemento) => texto(colorExplicito(e)?.highlight);

const trazoExplicito = (e: Elemento) => obj(e.trazo) && bool(obj(e.trazo)!.explicit) === true ? obj(e.trazo)! : undefined;
export const estiloLinea = (e: Elemento) => texto(trazoExplicito(e)?.style);
export const grosorLinea = (e: Elemento) => num(trazoExplicito(e)?.width);
export const radioEsquina = (e: Elemento) => num(trazoExplicito(e)?.radius);

export interface Estilo {
  familia: string; peso: number; tamano: number; interlineado?: number; espaciado?: number;
  cursiva: boolean; subrayado: boolean; tachado: boolean;
}
export function estiloDe(v: Json | undefined): Estilo {
  const j = obj(v);
  return {
    familia: texto(j?.family) ?? "montserrat", peso: num(j?.weight) ?? 500, tamano: num(j?.size) ?? 16,
    interlineado: num(j?.lineHeight), espaciado: num(j?.letterSpacing),
    cursiva: bool(j?.italic) ?? false, subrayado: bool(j?.underline) ?? false, tachado: bool(j?.strike) ?? false,
  };
}
export function estiloAJson(s: Estilo): JsonObjeto {
  const o: JsonObjeto = { family: s.familia, weight: s.peso, size: s.tamano };
  if (s.interlineado !== undefined) o.lineHeight = s.interlineado;
  if (s.espaciado !== undefined) o.letterSpacing = s.espaciado;
  if (s.cursiva) o.italic = true;
  if (s.subrayado) o.underline = true;
  if (s.tachado) o.strike = true;
  return o;
}

export const partes = (e: Elemento): JsonObjeto[] =>
  (lista(e.text) ?? []).filter((p): p is JsonObjeto => obj(p) !== undefined);

export function estilos(e: Elemento): Estilo[] {
  switch (el.tipo(e)) {
    case "text": case "table": case "code": return [estiloDe(e.style)];
    case "shape": return partes(e).map((p) => estiloDe(p.style));
    default: return [];
  }
}

export function tieneTexto(e: Elemento): boolean {
  const t = el.tipo(e);
  if (t === "text" || t === "table" || t === "code") return true;
  return t === "shape" && partes(e).length > 0;
}

export function alineacion(e: Elemento): string {
  const a = texto(e.textAlign);
  if (a !== undefined) return a;
  const t = el.tipo(e);
  if (t === "text") return texto(e.align) ?? "left";
  if (t === "code") return "left";
  return el.compilado(e) ? "left" : "center";
}

const ESTILO_FIGURA: Estilo = { familia: "montserrat", peso: 700, tamano: 20, cursiva: false, subrayado: false, tachado: false };

export function comun<T>(sobre: readonly Elemento[], f: (e: Elemento) => T | undefined): T | undefined {
  if (sobre.length === 0) return undefined;
  const v = f(sobre[0]);
  return sobre.every((e) => f(e) === v) ? v : undefined;
}

export interface EstiloComun {
  familia?: string; peso?: number; cursiva?: boolean; subrayado?: boolean; tamano?: number; alineacion?: string;
}

export function estiloComun(sel: readonly Elemento[]): EstiloComun {
  let todos = sel.flatMap(estilos);
  if (todos.length === 0 && sel.some((e) => ["shape", "text", "frame"].includes(el.tipo(e)))) todos = [ESTILO_FIGURA];
  const alineaciones = sel
    .filter((e) => el.tipo(e) === "text" || (el.tipo(e) === "shape" && tieneTexto(e)))
    .map(alineacion);
  const igual = <T,>(f: (s: Estilo) => T): T | undefined => {
    if (todos.length === 0) return undefined;
    const v = f(todos[0]);
    return todos.every((s) => f(s) === v) ? v : undefined;
  };
  return {
    familia: igual((s) => s.familia), peso: igual((s) => s.peso), cursiva: igual((s) => s.cursiva),
    subrayado: igual((s) => s.subrayado),
    tamano: todos.length ? Math.max(...todos.map((s) => s.tamano)) : undefined,
    alineacion: alineaciones.length && alineaciones.every((a) => a === alineaciones[0]) ? alineaciones[0] : undefined,
  };
}


export const figuras = (sel: readonly Elemento[]) => sel.filter((e) => el.tipo(e) === "shape");
export const secciones = (sel: readonly Elemento[]) => sel.filter((e) => el.tipo(e) === "frame");
export const conTrazo = (sel: readonly Elemento[]) => [...figuras(sel), ...secciones(sel)];
export const conLetras = (sel: readonly Elemento[]) => sel.filter((e) => ["shape", "text"].includes(el.tipo(e)));
export const conTexto = (sel: readonly Elemento[]) =>
  sel.some((e) => tieneTexto(e) || ["shape", "text", "frame"].includes(el.tipo(e)));
