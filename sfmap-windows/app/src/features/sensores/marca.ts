import { el, type Elemento } from "../modelo";
import { conAlfa, type Tema } from "../tema";

export type Marca = "documento" | "pagina" | "video" | "web" | "app";
export type TipoDestino = Marca | "elemento";

export const marcaDe = (destino: { tipo: TipoDestino } | null): Marca | null =>
  destino ? (destino.tipo === "elemento" ? "pagina" : destino.tipo) : null;

const radioMarca = (zoom: number) => 7 / zoom;

export function pintarMarcaDestino(ctx: CanvasRenderingContext2D, e: Elemento, m: Marca | null, zoom: number, t: Tema): void {
  if (!m) return;
  const w = el.ancho(e), h = el.alto(e);
  if (e.openOnClick === true && Math.min(w, h) * zoom < 90) return;
  const r = radioMarca(zoom);
  const cx = el.x(e) + w - r - 6 / zoom, cy = el.y(e) + r + 6 / zoom;
  const s = r * 0.44;

  ctx.save();
  ctx.globalAlpha = el.opacidad(e) * 0.9;
  ctx.fillStyle = conAlfa(t.acento, 0.22);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.acento;
  ctx.fillStyle = t.acento;
  ctx.lineWidth = 1.3 / zoom;
  ctx.setLineDash([]);
  ctx.lineJoin = "round"; ctx.lineCap = "round";

  const linea = (pts: [number, number][], cerrar = false) => {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
    if (cerrar) ctx.closePath();
  };
  ctx.beginPath();
  switch (m) {
    case "documento": {
      const ww = s * 1.35, hh = s * 1.75, dob = s * 0.62;
      linea([[cx - ww / 2, cy - hh / 2], [cx + ww / 2 - dob, cy - hh / 2], [cx + ww / 2, cy - hh / 2 + dob],
        [cx + ww / 2, cy + hh / 2], [cx - ww / 2, cy + hh / 2]], true);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k < 2; k++) {
        const yy = cy + s * (0.1 + k * 0.55);
        linea([[cx - ww / 2 + s * 0.3, yy], [cx + ww / 2 - s * 0.3, yy]]);
      }
      ctx.stroke();
      break;
    }
    case "pagina": {
      const n = s * 0.34;
      const ps: [number, number][] = [[cx - s * 0.85, cy - s * 0.75], [cx + s * 0.85, cy - s * 0.15], [cx - s * 0.15, cy + s * 0.95]];
      linea([ps[0], ps[1]]);
      linea([ps[1], ps[2]]);
      ctx.stroke();
      for (const p of ps) { ctx.beginPath(); ctx.ellipse(p[0], p[1], n, n, 0, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case "video":
      linea([[cx - s * 0.62, cy - s * 0.95], [cx + s, cy], [cx - s * 0.62, cy + s * 0.95]], true);
      ctx.fill();
      break;
    case "web":
      ctx.arc(cx - s * 0.55, cy + s * 0.55, s, -Math.PI * 0.25, Math.PI * 0.85, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + s * 0.55, cy - s * 0.55, s, Math.PI * 0.75, Math.PI * 1.85, false);
      ctx.stroke();
      break;
    case "app":
      ctx.roundRect(cx - s, cy - s * 0.55, s * 1.55, s * 1.55, s * 0.28);
      ctx.stroke();
      ctx.beginPath();
      linea([[cx + s * 0.05, cy - s * 0.05], [cx + s, cy - s]]);
      ctx.stroke();
      ctx.beginPath();
      linea([[cx + s * 0.32, cy - s], [cx + s, cy - s], [cx + s, cy - s * 0.32]]);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

export function pintarVeloVideo(ctx: CanvasRenderingContext2D, e: Elemento, zoom: number): void {
  const w = el.ancho(e), h = el.alto(e);
  const rad = Math.min(Math.min(w, h) * 0.16, 26 / zoom);
  const cx = el.x(e) + w / 2, cy = el.y(e) + h / 2;
  ctx.save();
  ctx.globalAlpha = el.opacidad(e) * 0.92;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rad, rad, 0, 0, Math.PI * 2);
  ctx.fill();
  const s = rad * 0.46;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.6, cy - s);
  ctx.lineTo(cx + s, cy);
  ctx.lineTo(cx - s * 0.6, cy + s);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}
