import type { Tema } from "../tema";
import { hex, hsvARgb, matiz, puntoDe, rgbAHsv, type Caja, type Rgb } from "./espectro";

export function pintarEspectro(
  lienzos: { cuadro: HTMLCanvasElement; tono: HTMLCanvasElement }, cuadro: Caja, tono: Caja, base: Rgb, hayColor: boolean, tema: Tema, dpr: number,
): void {
  const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) => {
    c.beginPath(); c.roundRect(x, y, w, hh, r);
  };
  const hh = matiz(base);
  const tr = tema.roles.card.trazo.color;
  const c = lienzos.cuadro.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, cuadro.w, cuadro.h);
  c.save();
  rr(c, 0, 0, cuadro.w, cuadro.h, 8); c.clip();
  const gx = c.createLinearGradient(0, 0, cuadro.w, 0);
  const puro = hsvARgb(hh, 1, 1);
  gx.addColorStop(0, "#fff"); gx.addColorStop(1, hex(puro));
  c.fillStyle = gx; c.fillRect(0, 0, cuadro.w, cuadro.h);
  const gy = c.createLinearGradient(0, 0, 0, cuadro.h);
  gy.addColorStop(0, "rgba(0,0,0,0)"); gy.addColorStop(1, "#000");
  c.fillStyle = gy; c.fillRect(0, 0, cuadro.w, cuadro.h);
  c.restore();
  rr(c, 0.5, 0.5, cuadro.w - 1, cuadro.h - 1, 8); c.strokeStyle = tr; c.lineWidth = 1; c.stroke();

  const t = lienzos.tono.getContext("2d")!;
  t.setTransform(dpr, 0, 0, dpr, 0, 0);
  t.clearRect(0, 0, tono.w, tono.h);
  t.save();
  rr(t, 0, 0, tono.w, tono.h, tono.h / 2); t.clip();
  for (let x = 0; x < tono.w; x++) { t.fillStyle = hex(hsvARgb(x / tono.w, 1, 1)); t.fillRect(x, 0, 1.5, tono.h); }
  t.restore();
  rr(t, 0.5, 0.5, tono.w - 1, tono.h - 1, tono.h / 2); t.strokeStyle = tr; t.lineWidth = 1; t.stroke();

  if (!hayColor) return;
  const hsv = rgbAHsv(base);
  if (hsv.s > 0.04) {
    const ax = hh * tono.w;
    t.beginPath(); t.moveTo(ax, 1); t.lineTo(ax, tono.h - 1); t.strokeStyle = "#fff"; t.lineWidth = 3; t.stroke();
    t.beginPath(); t.moveTo(ax, 1); t.lineTo(ax, tono.h - 1); t.strokeStyle = "rgba(0,0,0,.55)"; t.lineWidth = 1; t.stroke();
  }
  const p = puntoDe(base, { x: 0, y: 0, w: cuadro.w, h: cuadro.h });
  c.lineWidth = 2; c.strokeStyle = "#fff"; c.beginPath(); c.arc(p.x, p.y, 5.5, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1; c.strokeStyle = "rgba(0,0,0,.5)"; c.beginPath(); c.arc(p.x, p.y, 6.5, 0, Math.PI * 2); c.stroke();
}
