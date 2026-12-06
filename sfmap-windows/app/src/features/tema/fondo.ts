import type { InfoPintado, Lienzo } from "../lienzo";
import { conAlfa } from "./color";
import { temaDe } from "./resolver";


export type ModoFondo = "liso" | "puntos" | "cuadricula";

export const PASO_BASE = 20;
export const MIN_PX = 14;
const RADIO_PUNTO = 1.1;
const ALFA_CUADRICULA = 0.75;

let modo: ModoFondo = "puntos";

export const modoFondo = (): ModoFondo => modo;
export function ponerModoFondo(lienzo: Lienzo, nuevo: ModoFondo): void {
  modo = nuevo;
  lienzo.redibujar();
}

export function pasoParaZoom(zoom: number): number {
  let paso = PASO_BASE;
  if (!(zoom > 0) || !Number.isFinite(zoom)) return paso;
  while (paso * zoom < MIN_PX) paso *= 2;
  while (paso * zoom > MIN_PX * 4 && paso > 1) paso /= 2;
  return paso;
}

export function pintarFondo(ctx: CanvasRenderingContext2D, info: InfoPintado, m: ModoFondo = modo): void {
  const t = temaDe(info.tema);
  const { ancho, alto, x: cx, y: cy, zoom } = info.camara;
  ctx.fillStyle = t.lienzo;
  ctx.fillRect(0, 0, ancho, alto);
  if (m === "liso") return;

  const paso = pasoParaZoom(zoom) * zoom;
  if (!(paso > 0.5)) return;
  const ox = ancho / 2 - cx * zoom, oy = alto / 2 - cy * zoom;
  const x0 = ox - Math.ceil(ox / paso) * paso, y0 = oy - Math.ceil(oy / paso) * paso;

  ctx.beginPath();
  if (m === "cuadricula") {
    ctx.strokeStyle = conAlfa(t.reticula, ALFA_CUADRICULA);
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (let x = x0; x < ancho + paso; x += paso) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, alto); }
    for (let y = y0; y < alto + paso; y += paso) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(ancho, Math.round(y) + 0.5); }
    ctx.stroke();
    return;
  }
  ctx.fillStyle = t.reticula;
  for (let y = y0; y < alto + paso; y += paso) {
    for (let x = x0; x < ancho + paso; x += paso) { ctx.moveTo(x + RADIO_PUNTO, y); ctx.arc(x, y, RADIO_PUNTO, 0, Math.PI * 2); }
  }
  ctx.fill();
}
