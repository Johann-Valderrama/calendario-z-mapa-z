import { el, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { colorResaltado, colorTextoBloque, colorTextoParte, conAlfa, rolDe, temaDe } from "../tema";
import { fuenteCss } from "./fuentes";
import {
  alineacionDe, barrasSilueta, baseEnPixel, engroseSuavizado, estiloDe, legible, lineasBloque, partesDe, xAlineada, type Estilo, type Parte,
} from "./maqueta";

function silueta(ctx: CanvasRenderingContext2D, lineas: string[], izq: number, arriba: number, ancho: number,
  lineH: number, tamano: number, color: string, alinea: string) {
  ctx.fillStyle = conAlfa(color, 0.28);
  for (const b of barrasSilueta(lineas, izq, arriba, ancho, lineH, tamano, alinea)) ctx.fillRect(b.x, b.y, b.width, b.height);
}

function prepararLetra(ctx: CanvasRenderingContext2D, est: Estilo, color: string) {
  const kern = est.espaciado ?? 0;
  ctx.font = fuenteCss(est.familia, est.peso, est.tamano, est.cursiva);
  ctx.letterSpacing = `${kern}px`;
  ctx.fontKerning = kern === 0 ? "none" : "normal";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
}

export function escribir(ctx: CanvasRenderingContext2D, linea: string, x: number, base: number, tamano: number,
  alPixelSiempre = true): void {
  const m = ctx.getTransform();
  const escala = Math.hypot(m.c, m.d);
  const g = engroseSuavizado(tamano * escala);
  const y = m.b === 0 && m.c === 0 && (alPixelSiempre || g > 0) ? baseEnPixel(base, m.d, m.f) : base;
  ctx.fillText(linea, x, y);
  if (g > 0 && escala > 0) {
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = g / escala;
    ctx.lineJoin = "round";
    ctx.strokeText(linea, x, y);
  }
}

function pintarParte(ctx: CanvasRenderingContext2D, e: Elemento, p: Parte, info: InfoPintado) {
  const t = temaDe(info.tema);
  const col = colorTextoParte(p.kind, e, t);
  const chip = p.kind === "chip";
  const ex = el.x(e), ey = el.y(e);
  const izq = ex + p.x + (chip ? 8 : 0);
  const ancho = p.ancho - (chip ? 16 : 0);
  const lineH = p.lineas.length === 0 ? p.alto : p.alto / p.lineas.length;
  const tam = p.estilo.tamano;
  const alinea = alineacionDe(e);

  if (chip && p.ancho > 0 && p.alto > 0) {
    ctx.fillStyle = rolDe(t, "sticky").relleno;
    ctx.beginPath();
    ctx.roundRect(ex + p.x, ey + p.y, p.ancho, p.alto, Math.min(5, p.ancho / 2, p.alto / 2));
    ctx.fill();
  }
  if (!legible(tam, info.zoom, info.detalle)) {
    silueta(ctx, p.lineas, izq, ey + p.y, ancho, lineH, tam, col, alinea);
    return;
  }
  prepararLetra(ctx, p.estilo, col);
  const resaltado = colorResaltado(e);
  p.lineas.forEach((linea, i) => {
    const w = ctx.measureText(linea).width;
    const x = xAlineada(alinea, izq, ancho, w);
    const base = ey + p.y + i * lineH + tam * 0.82;
    if (resaltado) {
      ctx.fillStyle = resaltado;
      ctx.fillRect(x - 3, base - tam * 0.86, w + 6, tam * 1.16);
      ctx.fillStyle = col;
    }
    escribir(ctx, linea, x, base, tam);
    if (p.estilo.subrayado || p.estilo.tachado) {
      const g = Math.max(1, tam * 0.055);
      if (p.estilo.subrayado) ctx.fillRect(x, base + tam * 0.14, w, g);
      if (p.estilo.tachado) ctx.fillRect(x, base - tam * 0.28, w, g);
    }
  });
}

export function pintarTextoLigado(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  if (info.editando) return;
  const partes = partesDe(e);
  if (partes.length === 0) return;
  ctx.save();
  for (const p of partes) pintarParte(ctx, e, p, info);
  ctx.restore();
}

export function pintarBloqueTexto(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  if (info.editando) return;
  const est = estiloDe(e.style);
  const col = colorTextoBloque(e, temaDe(info.tema));
  const lineas = lineasBloque(e);
  const lineH = est.tamano * (est.interlineado ?? 1.25);
  const ex = el.x(e), ey = el.y(e), ancho = el.ancho(e);
  const alinea = alineacionDe(e);
  if (!legible(est.tamano, info.zoom, info.detalle)) {
    silueta(ctx, lineas, ex, ey, ancho, lineH, est.tamano, col, alinea);
    return;
  }
  prepararLetra(ctx, est, col);
  lineas.forEach((linea, i) => {
    const x = xAlineada(alinea, ex, ancho, ctx.measureText(linea).width);
    escribir(ctx, linea, x, ey + i * lineH + est.tamano * 0.82, est.tamano);
  });
}
