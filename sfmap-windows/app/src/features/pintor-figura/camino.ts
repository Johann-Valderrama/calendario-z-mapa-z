import { contornoFigura, type Rect } from "../lienzo";

export function trazarFigura(ctx: CanvasRenderingContext2D, figura: string, r: Rect, radio: number): void {
  ctx.beginPath();
  if (figura === "ellipse") {
    ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, Math.max(0, r.width / 2), Math.max(0, r.height / 2), 0, 0, Math.PI * 2);
    return;
  }
  const pts = contornoFigura(figura, r);
  if (pts) {
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    return;
  }
  if (!(r.width > 0 && r.height > 0) || !Number.isFinite(r.x + r.y + r.width + r.height)) return;
  const rr = figura === "pill" ? Math.min(r.width, r.height) / 2 : Math.min(radio, r.width / 2, r.height / 2);
  const q = Number.isFinite(rr) ? Math.max(0, rr) : 0;
  const x0 = r.x, y0 = r.y, x1 = r.x + r.width, y1 = r.y + r.height;
  ctx.moveTo(x1, r.y + r.height / 2);
  ctx.arcTo(x1, y1, x0, y1, q); ctx.arcTo(x0, y1, x0, y0, q); ctx.arcTo(x0, y0, x1, y0, q); ctx.arcTo(x1, y0, x1, y1, q);
  ctx.closePath();
}
