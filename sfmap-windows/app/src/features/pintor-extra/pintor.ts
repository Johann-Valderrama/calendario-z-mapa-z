import { teclasPara } from "../plataforma";
import { el, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { escribirRenglon, fuenteCss } from "../pintor-texto";
import { rolDe, temaDe, type Tema } from "../tema";
import { caminoRedondeado } from "./camino";
import {
  baseCodigo, cabeceraHtml, estiloCodigo, etiquetaLenguaje, lineasCodigo, nombreHtml, rutaHtmlLocal, urlEmbed,
} from "./datos";

export type Alinea = "left" | "center" | "right";

export interface EstiloRenglon { familia: string; peso: number; tamano: number; cursiva?: boolean; espaciado?: number }

export const montserrat = (peso: number, tamano: number): EstiloRenglon => ({ familia: "montserrat", peso, tamano });

export function renglon(ctx: CanvasRenderingContext2D, texto: string, est: EstiloRenglon, color: string,
  x: number, y: number, ancho: number, alinea: Alinea): void {
  if (texto === "") return;
  const kern = est.espaciado ?? 0;
  ctx.font = fuenteCss(est.familia, est.peso, est.tamano, est.cursiva === true);
  ctx.fontKerning = "normal";
  ctx.letterSpacing = kern !== 0 ? `${kern}px` : "0px";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  const w = ctx.measureText(texto).width;
  const px = alinea === "center" ? x + (ancho - w) / 2 : alinea === "right" ? x + ancho - w : x;
  escribirRenglon(ctx, texto, px, y, est.tamano);
}

export function pintarCodigo(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const t = temaDe(info.tema);
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const camino = caminoRedondeado(x, y, w, h, 8);
  ctx.save();
  ctx.fillStyle = rolDe(t, "sticky").relleno;
  ctx.fill(camino);
  ctx.strokeStyle = rolDe(t, "card").trazo.color;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.stroke(camino);

  if (!info.editando) {
    const est = estiloCodigo(e);
    ctx.save();
    ctx.clip(camino);
    const letra = { familia: "jetbrains-mono", ...est };
    lineasCodigo(e).forEach((linea, i) =>
      renglon(ctx, linea, letra, t.cuerpoTexto, x + 14, baseCodigo(y, i, est.tamano), w - 28, "left"));
    ctx.restore();
  }
  const lang = etiquetaLenguaje(e);
  if (lang !== "") renglon(ctx, lang, montserrat(700, 10), t.pieTexto, x + w - 60, y + 14, 48, "right");
  ctx.restore();
}

const SEMAFORO: Record<Tema["nombre"], string[]> = {
  claro: ["255,59,48", "255,204,0", "40,205,65"],
  oscuro: ["255,69,58", "255,214,10", "50,215,75"],
};

function pintarEmbedWeb(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema) {
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const card = rolDe(t, "card");
  const camino = caminoRedondeado(x, y, w, h, 10);
  ctx.save();
  ctx.fillStyle = card.relleno;
  ctx.fill(camino);
  ctx.strokeStyle = card.trazo.color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([]);
  ctx.stroke(camino);
  ctx.save();
  ctx.clip(camino);
  ctx.fillStyle = rolDe(t, "sticky").relleno;
  ctx.fillRect(x, y, w, 30);
  ctx.restore();
  SEMAFORO[t.nombre].forEach((rgb, i) => {
    ctx.fillStyle = `rgba(${rgb},0.85)`;
    ctx.beginPath();
    ctx.ellipse(x + 12 + i * 14 + 3.5, y + 12 + 3.5, 3.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  renglon(ctx, urlEmbed(e), montserrat(600, 12), t.pieTexto, x + 56, y + 20, w - 68, "left");
  renglon(ctx, teclasPara("Ctrl + clic para abrirlo"), montserrat(600, 13), t.pieTexto, x, y + h / 2 + 20, w, "center");
  ctx.restore();
}

function pintarEmbedHtml(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema) {
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const cab = cabeceraHtml(w);
  ctx.save();
  ctx.fillStyle = rolDe(t, "card").relleno;
  ctx.fillRect(x, y, w, h);
  renglon(ctx, "Cargando HTML…", montserrat(500, w * 0.017), t.pieTexto, x, y + h / 2, w, "center");
  renglon(ctx, nombreHtml(e), montserrat(700, w * 0.0125), t.tituloTexto, x + cab / 3, y + cab * 0.65, w - cab, "left");
  ctx.strokeStyle = t.reticula;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export function pintarEmbed(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const t = temaDe(info.tema);
  if (rutaHtmlLocal(e) !== undefined) pintarEmbedHtml(ctx, e, t);
  else pintarEmbedWeb(ctx, e, t);
}
