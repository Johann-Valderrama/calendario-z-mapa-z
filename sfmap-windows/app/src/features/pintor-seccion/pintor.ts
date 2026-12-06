import { el, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { tamRotulo, xPastilla } from "./rotulo";
import { aplicarTrazo, nombreTinte, rellenoSeccion, rolDe, temaDe, tinteDe, tintaSobre, trazoElegido } from "../tema";


function trazarRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radio: number): void {
  const r = Number.isFinite(radio) ? Math.max(0, Math.min(radio, w / 2, h / 2)) : 0;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function alineacion(e: Elemento): string {
  if (typeof e.textAlign === "string") return e.textAlign;
  return el.compilado(e) ? "left" : "center";
}

export function pintarSeccion(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const t = temaDe(info.tema);
  const tin = tinteDe(nombreTinte(e), t);
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const mano = trazoElegido(e);

  ctx.save();
  if (w > 0 && h > 0) {
    trazarRect(ctx, x, y, w, h, mano.radio ?? rolDe(t, "tray").radio);
    ctx.fillStyle = rellenoSeccion(e, t);
    ctx.fill();
    const grosor = mano.grosor ?? 1.5;
    if (grosor > 0) {
      aplicarTrazo(ctx, { color: tin.filo, grosor, estilo: (mano.estilo ?? "solid") as "solid" | "dashed" | "dotted" });
      ctx.stroke();
    }
  }
  const titulo = el.titulo(e);
  if (titulo) pintarRotulo(ctx, e, titulo, tin.filo, x, y, w);
  ctx.restore();
}

function pintarRotulo(ctx: CanvasRenderingContext2D, e: Elemento, titulo: string, filo: string, x: number, y: number, w: number): void {
  const tam = tamRotulo(w);
  ctx.font = `800 ${tam}px "Montserrat", sans-serif`;
  ctx.letterSpacing = "0.6px";
  const texto = titulo.toUpperCase();
  const ancho = ctx.measureText(texto).width;
  const anchoCart = ancho + tam * 1.3;
  const alto = tam * 1.45;
  const xCart = xPastilla(alineacion(e), x, w, anchoCart);

  trazarRect(ctx, xCart, y - alto - 4, anchoCart, alto, 5);
  ctx.fillStyle = filo;
  ctx.fill();
  ctx.fillStyle = tintaSobre(filo);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(texto, xCart + tam * 0.65, y - 4 - alto * 0.28);
  ctx.letterSpacing = "0px";
}
