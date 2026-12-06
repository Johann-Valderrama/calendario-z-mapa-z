export const HONDO_CANTO = 11;

export const fuerzaCanto = (oscuro: boolean): number => (oscuro ? 0.74 : 0.075);

export function pintarCantoHundido(ctx: CanvasRenderingContext2D, ancho: number, alto: number, oscuro: boolean): void {
  if (!(ancho > 4 && alto > 4)) return;
  const fuerza = fuerzaCanto(oscuro);
  const h = HONDO_CANTO;
  const banda = (x: number, y: number, w: number, hh: number, x0: number, y0: number, x1: number, y1: number, f: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(0,0,0,${fuerza * f})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, hh);
  };
  ctx.save();
  ctx.globalAlpha = 1;
  banda(0, 0, ancho, h, 0, 0, 0, h, 1);
  banda(0, 0, h, alto, 0, 0, h, 0, 0.85);
  banda(0, alto - h, ancho, h, 0, alto, 0, alto - h, 0.26);
  banda(ancho - h, 0, h, alto, ancho, 0, ancho - h, 0, 0.26);
  ctx.restore();
}
