import { el, num, type Elemento, type Json, type JsonObjeto } from "../modelo";
import { colorLiteral, luminancia, mezclar } from "./color";
import { temaClaro, temaOscuro, type EstiloRol, type Tema, type Tinte, type Trazo } from "./tokens";


const propio = <T>(o: Record<string, T>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const esObjeto = (v: Json | undefined): v is JsonObjeto => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: Json | undefined) => (typeof v === "string" ? v : undefined);

export function temaDe(valor: unknown): Tema {
  const t = valor as Partial<Tema> | null | undefined;
  const esTema = !!t && typeof t === "object" && (t.nombre === "claro" || t.nombre === "oscuro")
    && typeof t.roles === "object" && t.roles !== null;
  return esTema ? (t as Tema) : temaClaro;
}
export const temaPorNombre = (n: string): Tema => (n === "oscuro" ? temaOscuro : temaClaro);


export function rolDe(t: Tema, nombre: string): EstiloRol {
  if (nombre === "tapa") return { relleno: t.lienzo, trazo: { color: t.lienzo, grosor: 0, estilo: "solid" }, radio: 0, sombra: false };
  return propio(t.roles, nombre) ?? t.roles.card;
}

export const claseConector = (e: Elemento): string => texto(e.kind) ?? "flujo";
export const trazoDeClase = (clase: string, t: Tema): Trazo => propio(t.aristas, clase) ?? t.aristas.flujo;
export const trazoConector = (e: Elemento, t: Tema): Trazo => trazoDeClase(claseConector(e), t);

export const nombreTinte = (e: Elemento): string => texto(e.tint) ?? "neutro";
export const tinteDe = (nombre: string, t: Tema): Tinte => propio(t.tintes, nombre) ?? t.tintes.neutro;

export function rampa(nombre: string, paso: number, t: Tema): string {
  const tin = propio(t.tintes, nombre);
  if (!tin) return rolDe(t, "card").relleno;
  return mezclar(tin.relleno, Math.max(0, Math.min(1, paso)), tin.filo);
}
export function rellenoSeccion(e: Elemento, t: Tema): string {
  const paso = num(e.paso);
  return paso !== undefined ? rampa(nombreTinte(e), paso, t) : tinteDe(nombreTinte(e), t).relleno;
}

export function tintaSobre(fondo: string): string {
  const lf = luminancia(fondo);
  const contraste = (c: string) => { const lt = luminancia(c); return (Math.max(lt, lf) + 0.05) / (Math.min(lt, lf) + 0.05); };
  const oscura = temaClaro.tituloTexto, clara = temaOscuro.tituloTexto;
  return contraste(oscura) >= contraste(clara) ? oscura : clara;
}


export function trazoElegido(e: Elemento): { estilo?: string; grosor?: number; radio?: number } {
  const z = e.trazo;
  if (!esObjeto(z) || z.explicit !== true) return {};
  return { estilo: texto(z.style), grosor: num(z.width), radio: num(z.radius) };
}

export function colorElegido(e: Elemento, campo: "fill" | "stroke" | "text" | "highlight"): string | undefined {
  return colorLiteral(el.colorElegido(e)?.[campo]);
}
export const colorResaltado = (e: Elemento): string | undefined => colorElegido(e, "highlight");

const territorio = (e: Elemento): string | undefined => (el.tipo(e) === "shape" ? texto(e.tint) : undefined);


export function rellenoDe(e: Elemento, t: Tema): string {
  const literal = colorElegido(e, "fill");
  if (literal) return literal;
  const nombre = territorio(e);
  const tin = nombre !== undefined ? propio(t.tintes, nombre) : undefined;
  if (tin) {
    if (e.marcador === true) return tin.filo;
    if (el.rol(e) === "drawn") return mezclar(tin.relleno, t.nombre === "claro" ? 0.28 : 0.10, tin.filo);
    return tin.relleno;
  }
  return rolDe(t, el.rol(e)).relleno;
}

export function contornoDe(e: Elemento, t: Tema): Trazo {
  const tr: Trazo = { ...rolDe(t, el.rol(e)).trazo };
  const nombre = territorio(e);
  const tin = nombre !== undefined ? propio(t.tintes, nombre) : undefined;
  if (tin) {
    tr.color = tin.filo;
    if (el.rol(e) === "drawn") tr.grosor = 7;
  }
  const stroke = colorElegido(e, "stroke");
  if (stroke) tr.color = stroke;
  const m = trazoElegido(e);
  if (m.estilo !== undefined) tr.estilo = m.estilo;
  if (m.grosor !== undefined) tr.grosor = m.grosor;
  return tr;
}

export const radioDe = (e: Elemento, t: Tema): number => trazoElegido(e).radio ?? rolDe(t, el.rol(e)).radio;


export function colorTextoParte(parte: string | { kind: string }, e: Elemento, t: Tema): string {
  const kind = typeof parte === "string" ? parte : parte.kind;
  const base = kind === "title" ? t.tituloTexto : kind === "caption" ? t.pieTexto : kind === "chip" ? t.chipTexto : t.cuerpoTexto;
  return colorElegido(e, "text") ?? base;
}
export const colorTextoBloque = (e: Elemento, t: Tema): string => colorElegido(e, "text") ?? t.tituloTexto;
export const colorTintaDe = (e: Elemento, t: Tema): string => colorLiteral(el.colorTinta(e)) ?? t.tinta;


export function dashDe(estilo: string, grosor: number): number[] {
  const u = grosor * 2;
  return estilo === "dashed" ? [u * 2.2, u * 1.4] : estilo === "dotted" ? [0.1, u * 1.6] : [];
}
export function aplicarTrazo(ctx: CanvasRenderingContext2D, tr: Trazo): void {
  ctx.strokeStyle = tr.color;
  ctx.lineWidth = tr.grosor;
  ctx.setLineDash(dashDe(tr.estilo, tr.grosor));
  if (tr.estilo === "dotted") ctx.lineCap = "round";
}

export const SOMBRA_FIGURA = { dx: 0, dy: 3, blur: 14, color: "rgba(0,0,0,0.18)" } as const;
