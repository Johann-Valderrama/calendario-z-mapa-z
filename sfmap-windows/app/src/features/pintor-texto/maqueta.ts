import { el, num, type Elemento, type Json } from "../modelo";


export interface Estilo {
  familia: string;
  peso: number;
  tamano: number;
  interlineado?: number;
  espaciado?: number;
  cursiva: boolean;
  subrayado: boolean;
  tachado: boolean;
}

export interface Parte {
  kind: string;
  lineas: string[];
  x: number;
  y: number;
  ancho: number;
  alto: number;
  estilo: Estilo;
}

const obj = (v: Json | undefined) => (typeof v === "object" && v !== null && !Array.isArray(v) ? v : undefined);
const cadenas = (v: Json | undefined) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);

export function estiloDe(v: Json | undefined): Estilo {
  const j = obj(v);
  const s = (k: string) => (typeof j?.[k] === "string" ? (j[k] as string) : undefined);
  const b = (k: string) => j?.[k] === true;
  return {
    familia: s("family") ?? "montserrat",
    peso: num(j?.weight) ?? 500,
    tamano: num(j?.size) ?? 16,
    interlineado: num(j?.lineHeight),
    espaciado: num(j?.letterSpacing),
    cursiva: b("italic"),
    subrayado: b("underline"),
    tachado: b("strike"),
  };
}

export function partesDe(e: Elemento): Parte[] {
  if (el.tipo(e) !== "shape" || !Array.isArray(e.text)) return [];
  const out: Parte[] = [];
  for (const v of e.text) {
    const p = obj(v);
    if (!p) continue;
    out.push({
      kind: typeof p.kind === "string" ? p.kind : "title",
      lineas: cadenas(p.lines),
      x: num(p.x) ?? 0, y: num(p.y) ?? 0, ancho: num(p.width) ?? 0, alto: num(p.height) ?? 0,
      estilo: estiloDe(p.style),
    });
  }
  return out;
}

export function lineasBloque(e: Elemento): string[] {
  const l = el.lineas(e);
  return l.length ? l : [el.textoLibre(e) ?? ""];
}

export function alineacionDe(e: Elemento): string {
  if (typeof e.textAlign === "string") return e.textAlign;
  const t = el.tipo(e);
  if (t === "text") return typeof e.align === "string" ? e.align : "left";
  if (t === "code") return "left";
  return el.compilado(e) ? "left" : "center";
}

export function xAlineada(alinea: string, izq: number, ancho: number, w: number): number {
  if (alinea === "center") return izq + (ancho - w) / 2;
  if (alinea === "right") return izq + ancho - w;
  return izq;
}

export function baseEnPixel(base: number, escalaY: number, origenY: number): number {
  if (!(escalaY > 0)) return base;
  return (Math.ceil(base * escalaY + origenY - 1e-6) - origenY) / escalaY;
}

export const ENGROSE_PX = 0.3;
export const ENGROSE_DESDE_PPEM = 8;
export const engroseSuavizado = (ppem: number) => (ppem > ENGROSE_DESDE_PPEM ? Math.min(ENGROSE_PX, ppem * 0.016) : 0);

export const LOD_TEXTO_PX = 2.6;

export const legible = (tamano: number, zoom: number, detalle: boolean) => !detalle || tamano * zoom >= LOD_TEXTO_PX;

export const nCaracteres = (s: string) => Array.from(s).length;

export function barrasSilueta(lineas: string[], izq: number, arriba: number, ancho: number, lineH: number,
  tamano: number, alinea: string): { x: number; y: number; width: number; height: number }[] {
  return lineas.map((linea, i) => {
    const w = Math.min(ancho, nCaracteres(linea) * tamano * 0.52);
    return { x: xAlineada(alinea, izq, ancho, w), y: arriba + i * lineH + tamano * 0.25, width: w, height: tamano * 0.5 };
  });
}
