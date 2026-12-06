import { el, type Elemento } from "../modelo";
import { registrarPintor, type InfoPintado } from "../lienzo";
import { aplicarTrazo, contornoDe, radioDe, rellenoDe, rolDe, SOMBRA_FIGURA, seParece, temaDe } from "../tema";
import { pintarTextoLigado } from "../pintor-texto";
import { trazarFigura } from "./camino";


const escalaSombra = (ctx: CanvasRenderingContext2D, zoom: number) => {
  const m = ctx.getTransform();
  return zoom > 0 ? Math.hypot(m.a, m.b) / zoom : 1;
};

export function pintarFigura(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado): void {
  const t = temaDe(info.tema);
  const r = { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) };
  const rol = el.rol(e);
  const relleno = rellenoDe(e, t);

  ctx.save();
  trazarFigura(ctx, el.figura(e), r, radioDe(e, t));
  if (rolDe(t, rol).sombra) {
    const k = escalaSombra(ctx, info.zoom);
    ctx.shadowOffsetX = SOMBRA_FIGURA.dx * k;
    ctx.shadowOffsetY = SOMBRA_FIGURA.dy * k;
    ctx.shadowBlur = SOMBRA_FIGURA.blur * k;
    ctx.shadowColor = SOMBRA_FIGURA.color;
  }
  ctx.fillStyle = relleno;
  ctx.fill();
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;

  const trazo = contornoDe(e, t);
  if (trazo.grosor > 0) {
    aplicarTrazo(ctx, trazo);
    ctx.stroke();
  } else if (rol !== "tapa" && seParece(relleno, t.lienzo)) {
    ctx.strokeStyle = t.reticula;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.stroke();
  }
  ctx.restore();

  if (rol !== "widget") pintarTextoLigado(ctx, e, info);
}

export function activarPintorFigura(): () => void {
  return registrarPintor("shape", { pintar: pintarFigura });
}
