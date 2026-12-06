import { VARA_MRR_MS, type EstadoCronista, type PuntoMrr } from "../cronista";
import { GDate } from "../dia";
import { selloCabecera, type EstadoDia, type Lectura } from "../fuentes-dia";
import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { anchoTexto, pintarTexto } from "../sensores";
import { conAlfa, rolDe, type Tema } from "../tema";
import type { EntradaDia } from "../widgets-dia";
import { cabeceraWidget, cajaWidget, WPAD } from "../widgets-tareas";
import { avance as avanceDe, diasRestantes, finDelPacto, PACTO_EJEMPLO, type Pacto } from "./pacto";

const pad = WPAD;

export const lecturaMrr = (dia: EstadoDia): Lectura<PuntoMrr[]> => (dia as Partial<EstadoCronista>).mrr ?? {};

const miles = (n: number): string => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);

export function pintarCuerpoTrofeo(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, { dia, kit, ahora }: EntradaDia,
  pacto: Pacto = PACTO_EJEMPLO): void {
  const r: Rect = { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) };
  const maxX = r.x + r.width, maxY = r.y + r.height;
  const oro = t.tintes["ambar"]?.filo ?? t.acento;
  const hoy = ahora;
  const mrr = lecturaMrr(dia);
  let y = cabeceraWidget(ctx, t, r.x, r.y, r.width, "meta · ejemplo configurable", selloCabecera(mrr, VARA_MRR_MS, hoy, kit));

  const hImg = Math.min(r.height * 0.26, 230);
  const placa: Rect = { x: r.x + pad, y: y + 4, width: r.width - pad * 2, height: hImg };
  cajaWidget(ctx, placa.x, placa.y, placa.width, placa.height, 10, "#fafafa", t.nombre === "claro" ? rolDe(t, "card").trazo.color : null, 1.5);
  sinImagen(ctx, t, { x: placa.x + 10, y: placa.y + 10, width: placa.width - 20, height: placa.height - 20 });
  y = placa.y + placa.height + 14;

  pintarTexto(ctx, pacto.trofeo, r.x + pad, y, { tamano: 24, peso: 800, color: t.tituloTexto });
  y += 32;
  pintarTexto(ctx, pacto.gatillo.toUpperCase(), r.x + pad, y, { tamano: 16, peso: 800, color: oro, mono: true, espaciado: 1.4 });
  y += 30;

  const serie = mrr.valor;
  const ultimo = serie?.[serie.length - 1];
  if (!serie || !ultimo) {
    pintarTexto(ctx, "sin lectura del MRR — la barra no se pinta en cero", r.x + pad, y, { tamano: 17, peso: 600, color: t.pieTexto });
    return;
  }
  const avance = avanceDe(pacto, ultimo.mrr);
  const faltan = Math.max(0, pacto.meta - ultimo.mrr);
  const dias = diasRestantes(pacto, kit, hoy);
  const fin = finDelPacto(pacto, kit);

  pintarTexto(ctx, "$" + miles(Math.round(ultimo.mrr)), r.x + pad, y, { tamano: 44, peso: 800, color: t.tituloTexto, mono: true });
  const deMeta = `de $${Math.trunc(pacto.meta)}`;
  const wMeta = anchoTexto(deMeta, 19, 700, true);
  pintarTexto(ctx, deMeta, maxX - pad - wMeta, y + 22, { tamano: 19, peso: 700, color: t.pieTexto, mono: true });
  y += 56;

  const barra: Rect = { x: r.x + pad, y, width: r.width - pad * 2, height: 16 };
  cajaWidget(ctx, barra.x, barra.y, barra.width, barra.height, 8, rolDe(t, "sticky").relleno);
  if (avance > 0) cajaWidget(ctx, barra.x, barra.y, Math.max(barra.width * avance, 10), barra.height, 8, oro);
  y += 26;
  pintarTexto(ctx, `${Math.round(avance * 100)}% desde la base del pacto (configurable)`, r.x + pad, y, { tamano: 15, peso: 600, color: t.pieTexto, mono: true });
  y += 30;

  const mitad = (r.width - pad * 2 - 14) / 2;
  const pares: [string, string][] = [["FALTAN", "$" + miles(Math.round(faltan))], ["DÍAS", dias > 0 ? `${dias}` : "SE ACABÓ"]];
  for (const [i, [rotulo, valor]] of pares.entries()) {
    const c: Rect = { x: r.x + pad + i * (mitad + 14), y, width: mitad, height: 74 };
    cajaWidget(ctx, c.x, c.y, c.width, c.height, 8, rolDe(t, "sticky").relleno);
    pintarTexto(ctx, rotulo, c.x + 14, c.y + 10, { tamano: 14, peso: 800, color: t.pieTexto, mono: true, espaciado: 1.6 });
    const urge = rotulo === "DÍAS" && dias <= 14;
    pintarTexto(ctx, valor, c.x + 14, c.y + 30, { tamano: 30, peso: 800, color: urge ? oro : t.tituloTexto, mono: true });
  }
  y += 88;

  if (y + 44 <= maxY - pad) {
    pintarTexto(ctx, pacto.frases[0], r.x + pad, y, { tamano: 15, peso: 700, color: t.pieTexto });
    pintarTexto(ctx, pacto.frases[1], r.x + pad, y + 20, { tamano: 14, peso: 500, color: conAlfa(t.pieTexto, 0.75) });
    y += 52;
  }

  if (!(maxY - pad - y > 110)) return;
  pintarTexto(ctx, "la subida · y la pendiente que falta".toUpperCase(), r.x + pad, y, { tamano: 15, peso: 800, color: t.pieTexto, mono: true, espaciado: 1.8 });
  y += 26;
  const caja: Rect = { x: r.x + pad, y, width: r.width - pad * 2, height: maxY - pad - y - 22 };
  const cajaMaxX = caja.x + caja.width, cajaMaxY = caja.y + caja.height;
  const t0 = GDate.parse(serie[0].dia, kit.zona) ?? hoy;
  const t1 = fin;
  const lo = Math.min(pacto.base, Math.min(...serie.map((p) => p.mrr))) - 150;
  const hi = pacto.meta + 400;
  const py = (v: number) => cajaMaxY - ((v - lo) / Math.max(1, hi - lo)) * caja.height;
  const px = (d: Date) => {
    const f = (d.getTime() - t0.getTime()) / 1000 / Math.max(1, (t1.getTime() - t0.getTime()) / 1000);
    return caja.x + Math.max(0, Math.min(1, f)) * caja.width;
  };
  const linea = (color: string, grosor: number, guiones: number[], x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor;
    ctx.setLineDash(guiones);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  linea(conAlfa(oro, 0.5), 1.5, [7, 5], caja.x, py(pacto.meta), cajaMaxX, py(pacto.meta));
  pintarTexto(ctx, `$${Math.trunc(pacto.meta)} · ${GDate.formatDay(fin, kit.zona)}`, caja.x + 4, py(pacto.meta) + 4,
    { tamano: 13, peso: 700, color: conAlfa(oro, 0.85), mono: true });

  linea(conAlfa(oro, 0.75), 2, [5, 6], px(hoy), py(ultimo.mrr), px(t1), py(pacto.meta));

  ctx.setLineDash([]);
  ctx.strokeStyle = oro;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [i, p] of serie.entries()) {
    const d = GDate.parse(p.dia, kit.zona);
    if (!d) continue;
    if (i === 0) ctx.moveTo(px(d), py(p.mrr)); else ctx.lineTo(px(d), py(p.mrr));
  }
  ctx.stroke();
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  const punta = { x: px(hoy), y: py(ultimo.mrr) };
  ctx.fillStyle = oro;
  ctx.beginPath();
  ctx.ellipse(punta.x, punta.y, 5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  linea(t.reticula, 1, [3, 4], punta.x, caja.y, punta.x, cajaMaxY);
  ctx.setLineDash([]);
  pintarTexto(ctx, "hoy", punta.x + 6, cajaMaxY - 18, { tamano: 13, peso: 700, color: t.pieTexto, mono: true });
}

function sinImagen(ctx: CanvasRenderingContext2D, t: Tema, caja: Rect): void {
  cajaWidget(ctx, caja.x, caja.y, caja.width, caja.height, 8, rolDe(t, "sticky").relleno, rolDe(t, "card").trazo.color, 1);
  pintarTexto(ctx, "sin imagen del trofeo", caja.x + 12, caja.y + caja.height / 2 - 8, { tamano: 15, peso: 600, color: t.pieTexto, mono: true });
}
