export function caminoRedondeado(x: number, y: number, w: number, h: number, radio: number): Path2D {
  const p = new Path2D();
  if (!(w > 0 && h > 0) || !Number.isFinite(x + y + w + h)) return p;
  const r = Math.max(0, Math.min(radio, w / 2, h / 2));
  p.moveTo(x + w, y + h / 2);
  p.arcTo(x + w, y + h, x, y + h, r); p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.arcTo(x + w, y, x + w, y + h, r);
  p.closePath();
  return p;
}
