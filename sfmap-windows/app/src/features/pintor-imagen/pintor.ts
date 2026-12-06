import { el, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { conAlfa, rolDe, temaDe } from "../tema";
import { recorteDe, recorteEnPixeles } from "./recorte";


const LOD_IMAGEN_PX = 28;
const RADIO = 6;

const recortadas = new WeakMap<ImageBitmap, Map<string, HTMLCanvasElement>>();
function trozo(bm: ImageBitmap, r: { x: number; y: number; w: number; h: number }): HTMLCanvasElement {
  const clave = `${r.x},${r.y},${r.w},${r.h}`;
  let m = recortadas.get(bm);
  if (!m) recortadas.set(bm, (m = new Map()));
  let c = m.get(clave);
  if (!c) {
    c = document.createElement("canvas");
    c.width = r.w; c.height = r.h;
    c.getContext("2d")!.drawImage(bm, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    m.set(clave, c);
  }
  return c;
}

function trazarCaja(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(RADIO, w / 2, h / 2)));
}

export function pintarImagen(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const t = temaDe(info.tema);
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  if (!(w > 0 && h > 0)) return;
  ctx.save();
  trazarCaja(ctx, x, y, w, h);

  if (info.detalle && w * info.zoom < LOD_IMAGEN_PX) {
    ctx.fillStyle = conAlfa(rolDe(t, "sticky").relleno, 0.6);
    ctx.fill();
    ctx.restore();
    return;
  }

  const src = typeof e.src === "string" ? e.src : undefined;
  const bm = src ? info.imagenes.obtener(src) : null;
  if (bm) {
    const r = recorteEnPixeles(recorteDe(e), bm.width, bm.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clip();
    ctx.drawImage(r ? trozo(bm, r) : bm, x, y, w, h);
  } else {
    ctx.fillStyle = rolDe(t, "sticky").relleno;
    ctx.fill();
    ctx.strokeStyle = rolDe(t, "card").trazo.color;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    const alt = typeof e.alt === "string" ? e.alt : "imagen";
    if (alt) {
      ctx.font = '600 12px "Montserrat", sans-serif';
      ctx.fillStyle = t.pieTexto;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(alt, x + w / 2, y + h / 2);
    }
  }
  ctx.restore();
}
