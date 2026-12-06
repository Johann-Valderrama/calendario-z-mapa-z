import { el, num, type Elemento } from "../modelo";
import type { InfoPintado } from "../lienzo";
import { caminoRedondeado, renglon, type EstiloRenglon } from "../pintor-extra";
import { rolDe, temaDe } from "../tema";
import { baseDeFila, celdasDe, geometriaTabla } from "./tabla";

export function pintarTabla(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const g = geometriaTabla(e);
  if (!g) return;
  const t = temaDe(info.tema);
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const card = rolDe(t, "card");
  const borde = caminoRedondeado(x, y, w, h, 8);

  ctx.save();
  ctx.fillStyle = card.relleno;
  ctx.fill(borde);
  if (g.encabezado) {
    ctx.save();
    ctx.clip(borde);
    ctx.fillStyle = rolDe(t, "sticky").relleno;
    ctx.fillRect(x, y, w, g.altoFila);
    ctx.restore();
  }

  ctx.strokeStyle = card.trazo.color;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  const rejilla = new Path2D();
  for (const yy of g.lineasY) { rejilla.moveTo(x, yy); rejilla.lineTo(x + w, yy); }
  for (const xx of g.lineasX) { rejilla.moveTo(xx, y); rejilla.lineTo(xx, y + h); }
  ctx.stroke(rejilla);
  ctx.stroke(borde);

  const st = typeof e.style === "object" && e.style !== null && !Array.isArray(e.style) ? e.style : {};
  const est: EstiloRenglon = {
    familia: typeof st.family === "string" ? st.family : "montserrat",
    peso: num(st.weight) ?? 500,
    tamano: num(st.size) ?? 16,
    cursiva: st.italic === true,
    espaciado: num(st.letterSpacing) ?? 0,
  };
  for (const c of celdasDe(e, g)) {
    const cabecera = g.encabezado && c.f === 0;
    renglon(ctx, c.texto, cabecera ? { ...est, peso: 800 } : est, cabecera ? t.tituloTexto : t.cuerpoTexto,
      c.x + 12, baseDeFila(e, g, c.f, est.tamano), c.ancho - 24, "left");
  }
  ctx.restore();
}
