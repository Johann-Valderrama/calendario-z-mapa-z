import { el, type Elemento } from "../modelo";
import { caminoRedondeado } from "../pintor-extra";
import { conAlfa, rolDe, tintaSobre, tinteDe, type Tema } from "../tema";
import { escalaY, fraccion, marcasX, rotuloY } from "./ejes";
import { lectura } from "./lectura";
import { anchoTexto, pintarTexto } from "./texto";
import { chipsDeVentana, DIAS, ROTULO, ventanaElegida } from "./ventana";

function tamanoQueCabe(s: string, ancho: number, desde: number, hasta: number, peso: number, mono: boolean): number {
  for (let t = desde; t > hasta; t -= 1) if (anchoTexto(s, t, peso, mono) <= ancho) return t;
  return hasta;
}

export function pintarSensor(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const l = lectura(e);
  if (!l) return;
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const pad = 13;
  ctx.save();
  pintarTexto(ctx, l.etiqueta.toUpperCase(), x + pad, y + pad, { tamano: 9.5, peso: 700, color: t.pieTexto, mono: true, espaciado: 1.1 });

  const hayDato = l.valor !== null;
  const cifra = l.valor ?? "sin dato";
  const tamCifra = tamanoQueCabe(cifra, w - pad * 2 - (l.delta !== null ? 54 : 0), 27, 15, 700, true);
  const yCifra = y + pad + 16;
  pintarTexto(ctx, cifra, x + pad, yCifra, { tamano: tamCifra, peso: hayDato ? 700 : 500, color: hayDato ? t.tituloTexto : t.pieTexto, mono: true });

  if (hayDato && l.delta !== null && l.delta !== "") {
    const tin = tinteDe(l.signo < 0 ? "rojo" : "neutro", t);
    const anchoChip = anchoTexto(l.delta, 10, 700, true) + 16;
    const cx = x + w - pad - anchoChip, cy = yCifra + 3;
    ctx.fillStyle = tin.relleno;
    ctx.fill(caminoRedondeado(cx, cy, anchoChip, 19, 5));
    pintarTexto(ctx, l.delta, cx + 8, cy + 4, { tamano: 10, peso: 700, color: tin.etiqueta, mono: true });
  }

  const yBase = y + h - pad - (l.pie !== null || l.meta !== null ? 17 : 0);
  if (l.tendencia.length >= 2) {
    const top = yCifra + tamCifra + 16;
    chispa(ctx, t, l.tendencia, l.polaridad, l.fechas, (l.valor ?? "").startsWith("$"),
      { x: x + pad, y: top, width: w - pad * 2, height: Math.max(12, yBase - (yCifra + tamCifra + 22)) });
  }
  if (l.pie !== null) pintarTexto(ctx, l.pie, x + pad, y + h - pad - 11, { tamano: 9, peso: 500, color: t.pieTexto, mono: true });
  if (l.meta !== null) {
    const wm = anchoTexto(l.meta, 9, 700, true);
    pintarTexto(ctx, l.meta, x + w - pad - wm, y + h - pad - 11, { tamano: 9, peso: 700, color: t.acento, mono: true });
  }
  ctx.restore();
}

function chispa(ctx: CanvasRenderingContext2D, t: Tema, vs: number[], polaridad: number, fechas: string[], moneda: boolean,
  r0: { x: number; y: number; width: number; height: number }): void {
  if (!(r0.height > 6) || vs.length < 2) return;
  const anchoY = 46, altoX = 15;
  const r = { x: r0.x + anchoY, y: r0.y, width: Math.max(20, r0.width - anchoY), height: Math.max(10, r0.height - altoX) };
  const maxY = r.y + r.height, maxX = r.x + r.width;
  const deriva = (vs[vs.length - 1] - vs[0]) * polaridad;
  const signo = Math.abs(deriva) < 1e-9 ? 0 : deriva > 0 ? 1 : -1;
  const esc = escalaY(vs, r.height > 70 ? 4 : 3);
  const punto = (i: number) => ({
    x: r.x + (r.width * i) / (vs.length - 1),
    y: maxY - fraccion(esc, vs[i]) * (r.height - 3) - 1.5,
  });
  const col = signo < 0 ? tinteDe("rojo", t).etiqueta : t.acento;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r.x, maxY);
  for (let i = 0; i < vs.length; i++) { const p = punto(i); ctx.lineTo(p.x, p.y); }
  ctx.lineTo(maxX, maxY);
  ctx.closePath();
  ctx.fillStyle = conAlfa(col, 0.13);
  ctx.fill();

  const tenue = conAlfa(t.pieTexto, 0.6);
  for (const m of esc.marcas) {
    const yy = maxY - fraccion(esc, m) * (r.height - 3) - 1.5;
    if (yy < r.y - 1 || yy > maxY + 1) continue;
    ctx.strokeStyle = conAlfa(t.reticula, 0.75);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(r.x, yy); ctx.lineTo(maxX, yy); ctx.stroke();
    ctx.setLineDash([]);
    const et = rotuloY(m, esc.paso, moneda);
    const we = anchoTexto(et, 8.5, 700, true);
    pintarTexto(ctx, et, r.x - 6 - we, yy - 5, { tamano: 8.5, peso: 700, color: tenue, mono: true });
  }
  for (const mx of marcasX(fechas, DIAS[ventanaElegida()], r.width)) {
    const px = punto(mx.indice).x;
    ctx.strokeStyle = t.reticula;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, maxY); ctx.lineTo(px, maxY + 3); ctx.stroke();
    const wr = anchoTexto(mx.rotulo, 8.5, 700, true);
    const cx = mx.indice === 0 ? px : mx.indice === fechas.length - 1 ? px - wr : px - wr / 2;
    pintarTexto(ctx, mx.rotulo, cx, maxY + 4, { tamano: 8.5, peso: 600, color: tenue, mono: true });
  }

  ctx.beginPath();
  const p0 = punto(0);
  ctx.moveTo(p0.x, p0.y);
  for (let i = 1; i < vs.length; i++) { const p = punto(i); ctx.lineTo(p.x, p.y); }
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.setLineDash([]);
  ctx.stroke();

  const u = punto(vs.length - 1);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(u.x, u.y, 2.6, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function pintarVentanasDeSeccion(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const activa = ventanaElegida();
  for (const c of chipsDeVentana(e)) {
    const on = c.ventana === activa;
    ctx.save();
    const chip = caminoRedondeado(c.x, c.y, c.width, c.height, 7);
    ctx.fillStyle = on ? t.acento : rolDe(t, "sticky").relleno;
    ctx.fill(chip);
    if (!on) {
      ctx.strokeStyle = rolDe(t, "card").trazo.color;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.stroke(chip);
    }
    ctx.restore();
    const rot = ROTULO[c.ventana];
    const wr = anchoTexto(rot, 15, 800, true);
    pintarTexto(ctx, rot, c.x + c.width / 2 - wr / 2, c.y + 7,
      { tamano: 15, peso: 800, color: on ? tintaSobre(t.acento) : t.cuerpoTexto, mono: true, espaciado: 0.6 });
  }
}
