import { el, type Elemento } from "../modelo";
import { contornoFigura, type Punto, type Rect } from "../lienzo";
import { conAlfa, rolDe, type Tema } from "../tema";
import {
  CODO_R_PX, EXTREMO_R_PX, MANIJAS, MANIJA_PX, MANIJA_TEXTO_PX, PUERTO_R_PX, centroGiro, centroManija, extremosDe, puertosDe,
} from "./geometria";


const VUELTA = Math.PI * 2;
export const COLOR_GUIA = "#ff2d95";

export interface Guia { eje: "x" | "y"; valor: number; desde: number; hasta: number }

function circulo(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0, r), Math.max(0, r), 0, 0, VUELTA);
}

function rectRedondo(ctx: CanvasRenderingContext2D, r: Rect, radio: number) {
  ctx.beginPath();
  if (!(r.width > 0 && r.height > 0) || !Number.isFinite(r.x + r.y + r.width + r.height)) return;
  const q = Math.max(0, Math.min(radio, r.width / 2, r.height / 2));
  const x1 = r.x + r.width, y1 = r.y + r.height;
  ctx.moveTo(x1, r.y + r.height / 2);
  ctx.arcTo(x1, y1, r.x, y1, q); ctx.arcTo(r.x, y1, r.x, r.y, q); ctx.arcTo(r.x, r.y, x1, r.y, q); ctx.arcTo(x1, r.y, x1, y1, q);
  ctx.closePath();
}

function caminoFigura(ctx: CanvasRenderingContext2D, figura: string, r: Rect, radio: number) {
  if (figura === "ellipse") {
    ctx.beginPath();
    ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, Math.max(0, r.width / 2), Math.max(0, r.height / 2), 0, 0, VUELTA);
    return;
  }
  const pts = contornoFigura(figura, r);
  if (pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    return;
  }
  rectRedondo(ctx, r, figura === "pill" ? Math.min(r.width, r.height) / 2 : radio);
}

const insetar = (r: Rect, d: number): Rect => ({ x: r.x + d, y: r.y + d, width: r.width - 2 * d, height: r.height - 2 * d });

export function pintarSeleccion(ctx: CanvasRenderingContext2D, caja: Rect, z: number, t: Tema): void {
  ctx.save();
  ctx.strokeStyle = t.seleccion;
  ctx.lineWidth = 1.5 / z;
  ctx.setLineDash([]);
  const r = insetar(caja, -4 / z);
  ctx.strokeRect(r.x, r.y, r.width, r.height);
  ctx.restore();
}

export function pintarManijas(ctx: CanvasRenderingContext2D, r: Rect, texto: boolean, z: number, t: Tema): void {
  const lado = (texto ? MANIJA_TEXTO_PX : MANIJA_PX) / z;
  const card = rolDe(t, "card").relleno;
  ctx.save();
  ctx.lineWidth = (texto ? 1 : 1.5) / z;
  ctx.setLineDash([]);
  if (!texto) {
    const g = centroGiro(r, z);
    ctx.strokeStyle = t.seleccion;
    ctx.beginPath();
    ctx.moveTo(r.x + r.width / 2, r.y);
    ctx.lineTo(g.x, g.y + lado / 2);
    ctx.stroke();
    ctx.fillStyle = card;
    circulo(ctx, g.x, g.y, lado / 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const h of MANIJAS) {
    if (texto && (h === "n" || h === "s")) continue;
    const c = centroManija(r, h);
    if (texto) circulo(ctx, c.x, c.y, lado / 2);
    else rectRedondo(ctx, { x: c.x - lado / 2, y: c.y - lado / 2, width: lado, height: lado }, 2 / z);
    ctx.fillStyle = card;
    ctx.fill();
    ctx.strokeStyle = texto ? conAlfa(t.cuerpoTexto, 0.45) : t.seleccion;
    ctx.stroke();
  }
  ctx.restore();
}

export function pintarFlechaGiro(ctx: CanvasRenderingContext2D, r: Rect, esquina: string, z: number, t: Tema): void {
  const c = centroManija(r, esquina);
  const sx = esquina === "nw" || esquina === "sw" ? -1 : 1;
  const sy = esquina === "nw" || esquina === "ne" ? -1 : 1;
  const cx = c.x + (sx * 13) / z, cy = c.y + (sy * 13) / z;
  const radio = 6 / z;
  ctx.save();
  ctx.lineWidth = 1.8 / z;
  ctx.setLineDash([]);
  ctx.strokeStyle = t.seleccion;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0.5, 5.3, false);
  ctx.stroke();
  const fx = cx + Math.cos(5.3) * radio, fy = cy + Math.sin(5.3) * radio;
  const a = 5.3 - Math.PI / 2, l = 4 / z;
  ctx.beginPath();
  ctx.moveTo(fx + Math.cos(a + 0.5) * l, fy + Math.sin(a + 0.5) * l);
  ctx.lineTo(fx, fy);
  ctx.lineTo(fx + Math.cos(a - 2.2) * l, fy + Math.sin(a - 2.2) * l);
  ctx.stroke();
  ctx.restore();
}

export function pintarPuertos(ctx: CanvasRenderingContext2D, e: Elemento, activo: string | null, z: number, t: Tema): void {
  const r = PUERTO_R_PX / z;
  ctx.save();
  ctx.lineWidth = 1.6 / z;
  ctx.setLineDash([]);
  for (const { id, p } of puertosDe(e, z)) {
    const encendido = id === activo;
    ctx.fillStyle = encendido ? t.acento : rolDe(t, "card").relleno;
    circulo(ctx, p.x, p.y, encendido ? r * 1.35 : r);
    ctx.fill();
    ctx.strokeStyle = t.acento;
    ctx.stroke();
  }
  ctx.restore();
}

export function pintarExtremos(ctx: CanvasRenderingContext2D, conn: Elemento, agarrado: string | null, z: number, t: Tema): void {
  const r = EXTREMO_R_PX / z;
  ctx.save();
  ctx.lineWidth = 2 / z;
  ctx.setLineDash([]);
  for (const { cual, p } of extremosDe(conn)) {
    const rr = cual === agarrado ? r * 1.3 : r;
    ctx.fillStyle = rolDe(t, "card").relleno;
    circulo(ctx, p.x, p.y, rr);
    ctx.fill();
    ctx.strokeStyle = t.acento;
    ctx.stroke();
    ctx.fillStyle = t.acento;
    circulo(ctx, p.x, p.y, rr - r * 0.45);
    ctx.fill();
  }
  ctx.restore();
}

export function pintarCodos(ctx: CanvasRenderingContext2D, pts: readonly Punto[], z: number, t: Tema): void {
  if (pts.length === 0) return;
  const r = CODO_R_PX / z;
  ctx.save();
  ctx.lineWidth = 1.5 / z;
  ctx.setLineDash([]);
  for (const p of pts) {
    ctx.fillStyle = rolDe(t, "card").relleno;
    circulo(ctx, p.x, p.y, r);
    ctx.fill();
    ctx.strokeStyle = t.acento;
    ctx.stroke();
  }
  ctx.restore();
}

export function pintarMarquesina(ctx: CanvasRenderingContext2D, r: Rect, z: number, t: Tema): void {
  ctx.save();
  ctx.fillStyle = conAlfa(t.acento, 0.1);
  ctx.fillRect(r.x, r.y, r.width, r.height);
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = 1 / z;
  ctx.setLineDash([4 / z, 3 / z]);
  ctx.strokeRect(r.x, r.y, r.width, r.height);
  ctx.restore();
}

export function pintarFantasma(ctx: CanvasRenderingContext2D, figura: string, r: Rect, punteado: boolean, z: number, t: Tema): void {
  ctx.save();
  caminoFigura(ctx, figura, r, 12);
  ctx.fillStyle = conAlfa(t.acento, 0.07);
  ctx.fill();
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = 1.5 / z;
  ctx.setLineDash(punteado ? [6 / z, 4 / z] : []);
  ctx.stroke();
  ctx.restore();
}

export function pintarGuias(ctx: CanvasRenderingContext2D, gs: readonly Guia[], z: number): void {
  if (gs.length === 0) return;
  ctx.save();
  ctx.strokeStyle = COLOR_GUIA;
  ctx.lineWidth = 1 / z;
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const g of gs) {
    if (g.eje === "x") { ctx.moveTo(g.valor, g.desde); ctx.lineTo(g.valor, g.hasta); }
    else { ctx.moveTo(g.desde, g.valor); ctx.lineTo(g.hasta, g.valor); }
  }
  ctx.stroke();
  ctx.restore();
}

export function pintarConexion(ctx: CanvasRenderingContext2D, desde: Punto, hasta: Punto, sobre: boolean, z: number, t: Tema): void {
  ctx.save();
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = 2 / z;
  ctx.setLineDash(sobre ? [] : [6 / z, 4 / z]);
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.lineTo(hasta.x, hasta.y);
  ctx.stroke();
  const ang = Math.atan2(hasta.y - desde.y, hasta.x - desde.x);
  const l = 10 / z, w = 5.5 / z, c = Math.cos(ang), s = Math.sin(ang);
  ctx.fillStyle = t.acento;
  ctx.beginPath();
  ctx.moveTo(hasta.x, hasta.y);
  ctx.lineTo(hasta.x - c * l - s * w, hasta.y - s * l + c * w);
  ctx.lineTo(hasta.x - c * l + s * w, hasta.y - s * l - c * w);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function pintarObjetivo(ctx: CanvasRenderingContext2D, cajaVisual: Rect, z: number, t: Tema): void {
  ctx.save();
  rectRedondo(ctx, insetar(cajaVisual, -6 / z), 10 / z);
  ctx.fillStyle = conAlfa(t.acento, 0.1);
  ctx.fill();
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = 2.5 / z;
  ctx.setLineDash([]);
  ctx.stroke();
  ctx.restore();
}

export function pintarVeloRecorte(ctx: CanvasRenderingContext2D, vista: Rect, sel: Rect, z: number, t: Tema): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(vista.x, vista.y, vista.width, vista.height);
  ctx.rect(sel.x, sel.y, sel.width, sel.height);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill("evenodd");
  const g = 1.5 / z;
  ctx.setLineDash([]);
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = g;
  ctx.strokeRect(sel.x, sel.y, sel.width, sel.height);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = g * 0.7;
  ctx.beginPath();
  for (const f of [1 / 3, 2 / 3]) {
    ctx.moveTo(sel.x + sel.width * f, sel.y); ctx.lineTo(sel.x + sel.width * f, sel.y + sel.height);
    ctx.moveTo(sel.x, sel.y + sel.height * f); ctx.lineTo(sel.x + sel.width, sel.y + sel.height * f);
  }
  ctx.stroke();
  ctx.restore();
}

export function pintarSelloEnlace(ctx: CanvasRenderingContext2D, e: Elemento, z: number, t: Tema): void {
  const liga = typeof e.link === "string" ? e.link.trim() : "";
  if (liga === "") return;
  const w = el.ancho(e), h = el.alto(e);
  if (e.openOnClick === true && Math.min(w, h) * z < 90) return;
  const r = 7 / z;
  const cx = el.x(e) + w - r - 6 / z, cy = el.y(e) + r + 6 / z;
  const s = r * 0.44;
  ctx.save();
  ctx.globalAlpha = el.opacidad(e) * 0.9;
  ctx.fillStyle = conAlfa(t.acento, 0.22);
  circulo(ctx, cx, cy, r);
  ctx.fill();
  ctx.strokeStyle = t.acento;
  ctx.lineWidth = 1.3 / z;
  ctx.setLineDash([]);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx - s * 0.55, cy + s * 0.55, s, -Math.PI * 0.25, Math.PI * 0.85, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + s * 0.55, cy - s * 0.55, s, Math.PI * 0.75, Math.PI * 1.85, false);
  ctx.stroke();
  ctx.restore();
}
