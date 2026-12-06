import { el, num } from "../modelo";
import type { Elemento } from "../modelo";
import { distanciaASegmento, type InfoPintado, type Pintor, type Punto } from "../lienzo";
import { aplicarTrazo, temaDe, trazoConector } from "../tema";
import { cajaCamino, cajaEtiqueta, muestras, puntaFin, puntaInicio, ruta, trazarCamino } from "./trazo";


const LOD_TEXTO_PX = 2.6;
const legible = (tam: number, info: InfoPintado) => !info.detalle || tam * info.zoom >= LOD_TEXTO_PX;

const tamLetra = (e: Elemento): number => {
  const ls = e.labelStyle;
  const t = typeof ls === "object" && ls !== null && !Array.isArray(ls) ? num(ls.size) : undefined;
  return Math.max(9, Math.min(48, t ?? 11));
};

const escalaDe =(e: Elemento) => Math.max(0.5, Math.min(4, num(e.strokeScale) ?? 1));

function punta(ctx: CanvasRenderingContext2D, de: Punto, a: Punto, tipo: string, color: string, escala: number) {
  const ang = Math.atan2(a.y - de.y, a.x - de.x);
  const L = 11 * escala, W = 6 * escala;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  switch (tipo) {
    case "circulo":
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, W / 2, W / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "barra":
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x - sin * W, a.y + cos * W);
      ctx.lineTo(a.x + sin * W, a.y - cos * W);
      ctx.stroke();
      break;
    case "rombo":
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - (cos * L) / 1.6 - (sin * W) / 1.6, a.y - (sin * L) / 1.6 + (cos * W) / 1.6);
      ctx.lineTo(a.x - cos * L, a.y - sin * L);
      ctx.lineTo(a.x - (cos * L) / 1.6 + (sin * W) / 1.6, a.y - (sin * L) / 1.6 - (cos * W) / 1.6);
      ctx.closePath();
      ctx.fill();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - cos * L - sin * W, a.y - sin * L + cos * W);
      ctx.lineTo(a.x - cos * L + sin * W, a.y - sin * L - cos * W);
      ctx.closePath();
      ctx.fill();
  }
}

function pintar(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const pts = muestras(e);
  if (pts.length < 2) return;
  const t = trazoConector(e, temaDe(info.tema));
  const escala = escalaDe(e);
  aplicarTrazo(ctx, t);
  ctx.lineWidth = t.grosor * escala;
  ctx.lineJoin = "round";
  trazarCamino(ctx, e);
  ctx.stroke();
  ctx.setLineDash([]);
  const fin = puntaFin(e), ini = puntaInicio(e);
  if (fin !== "ninguna") punta(ctx, pts[pts.length - 2], pts[pts.length - 1], fin, t.color, escala);
  if (ini !== "ninguna") punta(ctx, pts[1], pts[0], ini, t.color, escala);
}

function pintarEncima(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const texto = el.etiqueta(e);
  if (ruta(e).length < 2 || !texto) return;
  const tam = tamLetra(e);
  if (!legible(tam, info)) return;
  const tema = temaDe(info.tema);
  ctx.font = `600 ${tam}px Montserrat`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const w = ctx.measureText(texto).width;
  const r = cajaEtiqueta(e, w + 12, tam * 1.5, info.obstaculos());
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = tema.lienzo;
  ctx.fillRect(r.x, r.y, r.width, r.height);
  ctx.globalAlpha = 1;
  ctx.fillStyle = tema.cuerpoTexto;
  const m = ctx.getTransform();
  const y = baseEnPixel(r.y + tam * 1.1, m.d, m.f);
  ctx.fillText(texto, r.x + X_TEXTO, y);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = DILATACION_GLIFO / Math.hypot(m.c, m.d);
  ctx.lineJoin = "round";
  ctx.strokeText(texto, r.x + X_TEXTO, y);
}

const DILATACION_GLIFO = 0.5;

const X_TEXTO = 5.6;

function baseEnPixel(base: number, escalaY: number, origenY: number): number {
  if (!(escalaY > 0)) return base;
  return (Math.ceil(base * escalaY + origenY - 1e-6) - origenY) / escalaY;
}

function contiene(e: Elemento, p: Punto, tol: number): boolean {
  const r = muestras(e);
  for (let i = 0; i + 1 < r.length; i++) if (distanciaASegmento(p, r[i], r[i + 1]) <= tol) return true;
  return false;
}

function cajaRecorte(e: Elemento) {
  const c = cajaCamino(e);
  return c ? { x: c.x - 80, y: c.y - 80, width: c.width + 160, height: c.height + 160 } : null;
}

export const pintorConector: Pintor = { capa: "conector", girar: false, pintar, pintarEncima, contiene, cajaRecorte };
