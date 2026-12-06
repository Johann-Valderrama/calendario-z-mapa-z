import type { Punto, Rect } from "../lienzo";
import { pintarLazo, type Vivo as VivoLazo } from "../lazo";
import { el, type Elemento } from "../modelo";
import { caminoRedondeado, montserrat, renglon } from "../pintor-extra";
import { conAlfa, rolDe, type Tema } from "../tema";
import {
  aPlano, ejeX, ejeY, formato, marcasY, piezas, piezasCrudas, plano, puntos, riel, rotulo, tipoMecanismo, unidad,
} from "./mecanismo";

const redondeado = (r: Rect, radio: number): Path2D => caminoRedondeado(r.x, r.y, r.width, r.height, radio);

function elipse(c: Punto, rad: number): Path2D {
  const p = new Path2D();
  p.ellipse(c.x, c.y, Math.abs(rad), Math.abs(rad), 0, 0, Math.PI * 2);
  return p;
}

interface Sombra { dy: number; blur: number }

function conSombra(ctx: CanvasRenderingContext2D, k: number, s: Sombra, pintar: () => void) {
  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = s.dy * k;
  ctx.shadowBlur = s.blur * k;
  pintar();
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}

interface Tonos { tenue: string; medio: string; fuerte: string }

export function tonos(e: Elemento, t: Tema): Tonos {
  const nombre = (el.tipo(e) === "shape" && typeof e.tint === "string" ? e.tint : null) ?? "morado";
  const tin = Object.prototype.hasOwnProperty.call(t.tintes, nombre) ? t.tintes[nombre] : null;
  if (!tin) return { tenue: rolDe(t, "card").relleno, medio: t.cuerpoTexto, fuerte: t.tituloTexto };
  return { tenue: tin.relleno, medio: tin.etiqueta, fuerte: tin.filo };
}

export interface Vivo { valor: number; senalado: number | null; escalaSombra: number; lazo?: VivoLazo }

export function pintarMecanismo(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, v: Vivo): boolean {
  const tipo = tipoMecanismo(e);
  const tn = tonos(e, t);
  ctx.save();
  if (tipo === "balance") balance(ctx, e, t, v.valor, tn);
  else if (tipo === "grafica") { grafica(ctx, e, t, v.senalado, tn, v.escalaSombra); ctx.restore(); return true; }
  else if (tipo === "lazo") pintarLazo(ctx, e, t, v.lazo, v.valor, tn, v.escalaSombra);
  else engranes(ctx, e, t, v.valor, tn);
  dial(ctx, e, t, v.valor, tn, v.escalaSombra);
  ctx.restore();
  return true;
}

function engranes(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, v: number, tn: Tonos) {
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const ps = piezas(e);
  const hayRotulos = ps.some((p) => p.rotulo !== "");
  const zonaAlto = h - 74 - (hayRotulos ? 26 : 0);
  const dMax = Math.min(zonaAlto * 0.92, (w / Math.max(1, ps.length)) * 1.5);
  const radios = ps.map((p) => (p.radio * dMax) / 2);
  const dx = [0];
  for (let i = 1; i < Math.max(1, radios.length); i++) dx.push(dx[i - 1] + (radios[i - 1] + radios[i]) * 0.90);
  const ancho = dx[dx.length - 1] + radios[0] + radios[radios.length - 1];
  const x0 = x + (w - ancho) / 2 + radios[0];
  const cy = y + 26 + zonaAlto / 2;
  const centros = dx.map((d) => ({ x: x0 + d, y: cy }));
  const mayor = Math.max(...radios);

  let angulo = v * 4 * Math.PI;
  radios.forEach((r, i) => {
    if (i > 0) angulo = -angulo * (ps[i - 1].dientes / ps[i].dientes);
    rueda(ctx, centros[i], r, ps[i].dientes, angulo,
      i === 0 ? conAlfa(tn.medio, 0.30) : tn.tenue, i === 0 ? tn.fuerte : tn.medio, i === 0 ? 6 : 4);
    if (ps[i].rotulo !== "") renglon(ctx, ps[i].rotulo, montserrat(700, 15), t.pieTexto, centros[i].x - r, cy + mayor + 14, r * 2, "center");
  });
}

function balance(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, v: number, tn: Tonos) {
  const ps = piezasCrudas(e);
  if (ps.length === 0) return;
  const zona = { x: el.x(e) + 40, y: el.y(e) + 26, width: el.ancho(e) - 80, height: el.alto(e) - 100 };
  const gap = 22;
  const alto = (zona.height - gap * (ps.length - 1)) / ps.length;
  ps.forEach((p, i) => {
    const y = zona.y + i * (alto + gap);
    const frac = p.radio >= 0 ? v : 1 - v;
    const pista = { x: zona.x + 210, y, width: zona.width - 210, height: alto };
    renglon(ctx, p.rotulo, montserrat(800, 19), t.cuerpoTexto, zona.x, y + alto / 2 - 11, 196, "right");

    const fondo = redondeado(pista, 8);
    ctx.fillStyle = rolDe(t, "sticky").relleno;
    ctx.fill(fondo);
    const lleno = redondeado({ x: pista.x, y: pista.y, width: Math.max(6, pista.width * frac), height: pista.height }, 8);
    ctx.save();
    ctx.clip(fondo);
    ctx.fillStyle = conAlfa(p.radio >= 0 ? tn.medio : tn.fuerte, 0.55);
    ctx.fill(lleno);
    ctx.restore();
    ctx.strokeStyle = conAlfa(tn.medio, 0.45);
    ctx.lineWidth = 2;
    ctx.stroke(fondo);
  });
}

function grafica(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, senalado: number | null, tn: Tonos, k: number) {
  const x = el.x(e), y = el.y(e), w = el.ancho(e), h = el.alto(e);
  const r = plano(e), ps = puntos(e);
  const [x0, x1] = ejeX(e), y1 = ejeY(e);
  const maxX = r.x + r.width, maxY = r.y + r.height;
  ctx.setLineDash([]);

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = t.reticula;
  ctx.beginPath();
  for (const m of marcasY(e)) {
    const yy = maxY - (Math.min(m.v, y1) / y1) * r.height;
    ctx.moveTo(r.x, yy); ctx.lineTo(maxX, yy);
    renglon(ctx, m.t, montserrat(700, 20), t.pieTexto, x, yy - 12, 130, "right");
  }
  ctx.stroke();

  ctx.strokeStyle = conAlfa(t.cuerpoTexto, 0.55);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(r.x, r.y); ctx.lineTo(r.x, maxY); ctx.lineTo(maxX, maxY);
  ctx.stroke();

  for (let a = Math.ceil(x0); a <= x1; a += 1) {
    const xx = r.x + ((a - x0) / (x1 - x0)) * r.width;
    ctx.strokeStyle = t.reticula; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(xx, maxY); ctx.lineTo(xx, maxY + 10); ctx.stroke();
    renglon(ctx, String(Math.trunc(a)), montserrat(700, 20), t.pieTexto, xx - 70, maxY + 18, 140, "center");
  }

  if (ps.length > 1) {
    ctx.strokeStyle = tn.medio;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ps.forEach((p, i) => { const c = aPlano(e, p); if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y); });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ps.forEach((p, i) => {
    const c = aPlano(e, p);
    const vivo = i === senalado;
    const rad = vivo ? 22 : 13;
    if (vivo) { ctx.fillStyle = conAlfa(tn.fuerte, 0.20); ctx.fill(elipse(c, 40)); }
    const punto = elipse(c, rad);
    ctx.fillStyle = p.apagado ? t.pieTexto : tn.fuerte;
    ctx.fill(punto);
    ctx.strokeStyle = t.lienzo; ctx.lineWidth = 3;
    ctx.stroke(punto);
  });

  if (senalado !== null && senalado < ps.length) {
    const p = ps[senalado], c = aPlano(e, p);
    const u = unidad(e);
    const sub = u === "" ? "" : `${formato(p.y)} ${u}`;
    const ancho = Math.max(260, grafemas(p.rotulo) * 15 + 60);
    const caja = { x: c.x - ancho / 2, y: c.y - 130, width: ancho, height: 96 };
    caja.x = Math.min(Math.max(caja.x, x + 8), x + w - ancho - 8);
    if (caja.y < y) caja.y = c.y + 44;
    const camino = redondeado(caja, 10);
    ctx.fillStyle = t.lienzo;
    conSombra(ctx, k, { dy: 3, blur: 10 }, () => ctx.fill(camino));
    ctx.strokeStyle = tn.fuerte; ctx.lineWidth = 3;
    ctx.stroke(camino);
    renglon(ctx, p.rotulo, montserrat(800, 22), t.tituloTexto, caja.x, caja.y + 16, caja.width, "center");
    renglon(ctx, sub, montserrat(700, 20), t.pieTexto, caja.x, caja.y + 54, caja.width, "center");
  } else {
    renglon(ctx, rotulo(e), montserrat(700, 20), t.pieTexto, x, y + h - 40, w, "center");
  }
}

interface Segmentador { segment(s: string): Iterable<unknown> }
const Segmenter = (Intl as unknown as { Segmenter?: new () => Segmentador }).Segmenter;
const segmentador = Segmenter ? new Segmenter() : null;
const grafemas = (s: string) => (segmentador ? [...segmentador.segment(s)].length : Array.from(s).length);

function rueda(ctx: CanvasRenderingContext2D, c: Punto, r: number, dientes: number, angulo: number,
  relleno: string, trazo: string, grosor: number) {
  const alto = r * 0.20;
  const rInt = r - alto;
  const paso = (2 * Math.PI) / dientes;
  const camino = new Path2D();
  const en = (a: number, rr: number) => ({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr });
  for (let i = 0; i < dientes; i++) {
    const a = angulo + i * paso;
    const p0 = en(a, rInt), p1 = en(a + paso * 0.16, r), p2 = en(a + paso * 0.34, r), p3 = en(a + paso * 0.50, rInt);
    if (i === 0) camino.moveTo(p0.x, p0.y); else camino.lineTo(p0.x, p0.y);
    camino.lineTo(p1.x, p1.y); camino.lineTo(p2.x, p2.y); camino.lineTo(p3.x, p3.y);
  }
  camino.closePath();

  ctx.save();
  ctx.fillStyle = relleno;
  ctx.fill(camino);
  ctx.strokeStyle = trazo;
  ctx.lineWidth = grosor; ctx.lineJoin = "round";
  ctx.stroke(camino);

  ctx.lineWidth = grosor * 0.8;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.lineTo(c.x + Math.cos(angulo) * rInt * 0.82, c.y + Math.sin(angulo) * rInt * 0.82);
  ctx.stroke();
  ctx.fillStyle = trazo;
  ctx.fill(elipse(c, r * 0.10));
  ctx.restore();
}

function dial(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, v: number, tn: Tonos, k: number) {
  const r = riel(e);
  const midY = r.y + r.height / 2;
  ctx.save();
  ctx.setLineDash([]);
  const pista = redondeado(r, r.height / 2);
  ctx.fillStyle = rolDe(t, "sticky").relleno;
  ctx.fill(pista);
  ctx.strokeStyle = conAlfa(tn.medio, 0.55);
  ctx.lineWidth = 2;
  ctx.stroke(pista);

  const lleno = redondeado({ x: r.x, y: r.y, width: Math.max(0, r.width * v), height: r.height }, r.height / 2);
  ctx.save();
  ctx.clip(pista);
  ctx.fillStyle = conAlfa(tn.medio, 0.45);
  ctx.fill(lleno);
  ctx.restore();

  const cx = r.x + r.width * v;
  const rad = r.height * 0.95;
  ctx.fillStyle = tn.fuerte;
  conSombra(ctx, k, { dy: 2, blur: 6 }, () => ctx.fill(elipse({ x: cx, y: midY }, rad)));
  ctx.strokeStyle = t.lienzo; ctx.lineWidth = 3;
  ctx.stroke(elipse({ x: cx, y: midY }, rad - 4));

  const s = rotulo(e);
  if (s !== "") {
    const margen = Math.min(40, el.ancho(e) * 0.08);
    renglon(ctx, s, montserrat(700, 15), t.pieTexto, el.x(e) + margen, midY - 9, r.x - (el.x(e) + margen) - 14, "right");
  }
  ctx.restore();
}
