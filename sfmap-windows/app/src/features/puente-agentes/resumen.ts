import { textoEditable } from "../editor-texto";
import { el, type Elemento, type Json } from "../modelo";

type Segmentador = { segment(s: string): Iterable<{ segment: string }> };
const Segmenter = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => Segmentador }).Segmenter;
const segmentador = Segmenter ? new Segmenter(undefined, { granularity: "grapheme" }) : null;

export function prefijoGrafemas(s: string, n: number): string {
  if (!segmentador) return [...s].slice(0, n).join("");
  let out = "", i = 0;
  for (const g of segmentador.segment(s)) {
    if (i++ >= n) break;
    out += g.segment;
  }
  return out;
}

const CRUDOS = ["name", "link", "evidence", "relation", "decision"] as const;

export function resumen(e: Elemento): Record<string, Json> {
  const tipo = el.tipo(e);
  const r: Record<string, Json> = { id: el.id(e), tipo };
  if (tipo === "shape") { r.rol = el.rol(e); r.forma = el.figura(e); }
  const t = textoEditable(e);
  if (t !== "") r.titulo = prefijoGrafemas(t, 120);
  const ti = el.titulo(e);
  if (tipo === "frame" && ti !== undefined) r.titulo = ti;
  for (const k of CRUDOS) if (e[k] !== undefined) r[k] = e[k] as Json;
  return r;
}

export const TOPE_CORTO = 120;

export function acotado(r: Record<string, Json>, e?: Elemento): Record<string, Json> {
  const t = e !== undefined && el.tipo(e) !== "frame" ? textoEditable(e) : "";
  let recortado = prefijoGrafemas(t, TOPE_CORTO) !== t;
  for (const k of ["titulo", ...CRUDOS]) {
    const v = r[k];
    if (v === undefined) continue;
    if (typeof v === "string") {
      const p = prefijoGrafemas(v, TOPE_CORTO);
      if (p !== v) { r[k] = p; recortado = true; }
    } else if (JSON.stringify(v).length > TOPE_CORTO) {
      delete r[k];
      recortado = true;
    }
  }
  if (recortado) r.recortado = true;
  return r;
}

export function corto(e: Elemento): Record<string, Json> {
  const r = resumen(e);
  r.x = el.x(e); r.y = el.y(e); r.width = el.ancho(e); r.height = el.alto(e);
  if (el.tipo(e) === "connector") {
    const d = el.desdeId(e), h = el.hastaId(e);
    if (d !== undefined) r.fromId = d;
    if (h !== undefined) r.toId = h;
  }
  return r;
}

const TEXTOS = ["text", "title", "label", "name", "code", "alt"];

function juntarTexto(v: unknown, out: string[]): void {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) juntarTexto(x, out);
  else if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.text === "string") out.push(o.text);
  }
}

export function textoVisible(e: Elemento): string {
  const out: string[] = [textoEditable(e)];
  for (const k of TEXTOS) juntarTexto(e[k], out);
  if (Array.isArray(e.cells)) juntarTexto((e.cells as unknown[]).flat(), out);
  return out.join("\n");
}
