import type { Elemento } from "../modelo";
import { el } from "../modelo";
import { caminoRedondeado } from "../pintor-extra";
import { anchoTexto, pintarTexto } from "../sensores";
import type { SelloCabecera } from "../fuentes-dia";
import type { Tema } from "../tema";

export const WPAD = 26;
export const WCABECERA = 60;

export function cajaWidget(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radio: number,
  relleno: string | null, trazo: string | null = null, grosor = 1.5): void {
  const p = caminoRedondeado(x, y, w, h, radio);
  if (relleno !== null) { ctx.fillStyle = relleno; ctx.fill(p); }
  if (trazo !== null) { ctx.strokeStyle = trazo; ctx.lineWidth = grosor; ctx.setLineDash([]); ctx.stroke(p); }
}

export function cabeceraWidget(ctx: CanvasRenderingContext2D, t: Tema, x: number, y: number, w: number, rotulo: string, sello: SelloCabecera): number {
  pintarTexto(ctx, rotulo.toUpperCase(), x + WPAD, y + WPAD, { tamano: 20, peso: 800, color: t.pieTexto, mono: true, espaciado: 2.2 });
  const color = sello.rojo ? (t.tintes["rojo"]?.etiqueta ?? t.pieTexto) : t.pieTexto;
  const ancho = anchoTexto(sello.texto, 17, 700, true);
  pintarTexto(ctx, sello.texto, x + w - WPAD - ancho, y + WPAD, { tamano: 17, peso: 700, color, mono: true });
  return y + WCABECERA;
}

export function marcoWidget(ctx: CanvasRenderingContext2D, e: Elemento, pintar: () => void): void {
  ctx.save();
  ctx.globalAlpha = el.opacidad(e);
  ctx.clip(caminoRedondeado(el.x(e), el.y(e), el.ancho(e), el.alto(e), 10));
  pintar();
  ctx.restore();
}
