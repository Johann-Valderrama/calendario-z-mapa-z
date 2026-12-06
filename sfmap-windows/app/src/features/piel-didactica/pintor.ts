import { el, num, type Elemento, type Json, type JsonObjeto } from "../modelo";
import { conAlfa, mezclar, rampa, rolDe, tintaSobre, trazoElegido, type Tema } from "../tema";
import { caminoRedondeado } from "../pintor-extra";
import { anchoTexto, envolver, pintarTexto } from "../sensores";

export const ROLES_DIDACTICOS: readonly string[] = ["circulo", "momentum", "termometro", "parrilla"];

interface Caja { x: number; y: number; width: number; height: number }
interface Tonos { tenue: string; medio: string; fuerte: string }

const objeto = (v: Json | undefined): JsonObjeto | undefined =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as JsonObjeto) : undefined;
const cadenas = (v: Json | undefined): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const cajaDe = (e: Elemento): Caja => ({ x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) });

function tonos(e: Elemento, t: Tema): Tonos {
  const n = typeof e.tint === "string" ? e.tint : "neutro";
  const tin = Object.prototype.hasOwnProperty.call(t.tintes, n) ? t.tintes[n] : undefined;
  return { tenue: rampa(n, 0.12, t), medio: rampa(n, 0.55, t), fuerte: tin ? tin.filo : t.acento };
}

function elipse(ctx: CanvasPath, r: Caja): void {
  ctx.moveTo(r.x + r.width, r.y + r.height / 2);
  ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, Math.max(0, r.width / 2), Math.max(0, r.height / 2), 0, 0, Math.PI * 2);
}

const redondeado = (r: Caja, radio: number): Path2D => caminoRedondeado(r.x, r.y, r.width, r.height, radio);

function textoCentrado(ctx: CanvasRenderingContext2D, t: Tema, s: string, r: Caja, tamPedido: number, peso: number,
  fondo: string | null, color: string | null = null, mono = false): void {
  let tam = tamPedido;
  const ancho = r.width - 16;
  const palabras = s.split(" ").filter((p) => p !== "");
  let masLarga = palabras[0] ?? s;
  for (const p of palabras.slice(1)) if (anchoTexto(masLarga, tam, peso, mono) < anchoTexto(p, tam, peso, mono)) masLarga = p;
  while (tam > 10 && anchoTexto(masLarga, tam, peso, mono) > ancho) tam -= 1;
  const lineas = envolver(s, ancho, tam, peso, Math.max(1, Math.trunc(r.height / (tam * 1.25))));
  const alto = lineas.length * tam * 1.25;
  let y = r.y + r.height / 2 - alto / 2;
  const tinta = color ?? (fondo !== null ? tintaSobre(fondo) : t.tituloTexto);
  for (const l of lineas) {
    const w = anchoTexto(l, tam, peso, mono);
    pintarTexto(ctx, l, r.x + r.width / 2 - w / 2, y, { tamano: tam, peso, color: tinta, mono });
    y += tam * 1.25;
  }
}

function flechaCurva(ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, alto: number,
  color: string, grosor: number): void {
  const ctrl = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - alto };
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.lineCap = "round";
  ctx.setLineDash([]);
  ctx.stroke();
  const ang = Math.atan2(b.y - ctrl.y, b.x - ctrl.x);
  const l = grosor * 3.2;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - Math.cos(ang - 0.42) * l, b.y - Math.sin(ang - 0.42) * l);
  ctx.lineTo(b.x - Math.cos(ang + 0.42) * l, b.y - Math.sin(ang + 0.42) * l);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function circulo(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const r = cajaDe(e);
  const c = tonos(e, t);
  ctx.beginPath(); elipse(ctx, r);
  ctx.fillStyle = c.tenue; ctx.fill();
  ctx.strokeStyle = c.fuerte;
  ctx.lineWidth = trazoElegido(e).grosor ?? 3;
  ctx.setLineDash([]);
  ctx.stroke();
  if (typeof e.rotulo === "string") {
    textoCentrado(ctx, t, e.rotulo.toUpperCase(), { x: r.x + 14, y: r.y + 10, width: r.width - 28, height: r.height - 20 },
      num(e.tam) ?? 19, 800, c.tenue);
  }
}

function momentum(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const m = objeto(e.momentum);
  const items = cadenas(m?.items);
  if (items.length < 2) return;
  const r = cajaDe(e);
  const c = tonos(e, t);
  const n = items.length;
  const pie = typeof m?.pie === "string" ? m.pie : null;
  const altoPie = (pie !== null ? 26 : 0) + 44;
  const zona = { x: r.x, y: r.y, width: r.width, height: r.height - altoPie };
  const dMax = Math.min(zona.height, zona.width / (n * 0.78));
  const diam = (i: number) => dMax * (0.34 + (0.66 * i) / (n - 1));
  let total = 0;
  for (let i = 0; i < n; i++) total += diam(i);
  const hueco = Math.max(10, (zona.width - total) / (n - 1));
  let x = zona.x;
  const centros: { x: number; y: number; d: number }[] = [];
  const fuera: { i: number; x: number; base: number }[] = [];
  for (let i = 0; i < n; i++) {
    const d = diam(i);
    centros.push({ x: x + d / 2, y: zona.y + zona.height - d / 2, d });
    x += d + hueco;
  }
  for (let i = 0; i < n - 1; i++) {
    const a = centros[i], b = centros[i + 1];
    flechaCurva(ctx, { x: a.x + (a.d / 2) * 0.72, y: a.y - (a.d / 2) * 0.72 }, { x: b.x - (b.d / 2) * 0.8, y: b.y - (b.d / 2) * 0.62 },
      dMax * 0.3, c.fuerte, 2.5);
  }
  centros.forEach((cen, i) => {
    const caja = { x: cen.x - cen.d / 2, y: cen.y - cen.d / 2, width: cen.d, height: cen.d };
    const relleno = mezclar(c.tenue, (i / (n - 1)) * 0.85, c.fuerte);
    ctx.beginPath(); elipse(ctx, caja);
    ctx.fillStyle = relleno; ctx.fill();
    ctx.strokeStyle = c.fuerte; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.stroke();
    const tam = Math.max(12, Math.min(21, cen.d * 0.17));
    if (anchoTexto(items[i], tam, 800) <= cen.d * 0.78) textoCentrado(ctx, t, items[i], caja, tam, 800, relleno);
    else fuera.push({ i, x: cen.x, base: caja.y + caja.height });
  });
  const tRot = 15;
  const ocupadoHasta = [-1e9, -1e9];
  for (const f of fuera) {
    const w = anchoTexto(items[f.i], tRot, 800);
    const xx = f.x - w / 2;
    const fila = xx > ocupadoHasta[0] + 8 ? 0 : 1;
    ocupadoHasta[fila] = xx + w;
    pintarTexto(ctx, items[f.i], xx, f.base + 6 + fila * 21, { tamano: tRot, peso: 800, color: t.cuerpoTexto });
  }
  if (pie !== null) pintarTexto(ctx, pie, r.x, r.y + r.height - 18, { tamano: 16, peso: 600, color: t.pieTexto });
}

function termometro(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const j = objeto(e.termometro);
  if (!j) return;
  const r = cajaDe(e);
  const c = tonos(e, t);
  const pct = num(j.pct);
  const rotulo = typeof j.rotulo === "string" ? j.rotulo : null;
  const altoRot = rotulo !== null ? 24 : 0;
  const cuerpo = { x: r.x, y: r.y + 22, width: r.width, height: r.height - 22 - altoRot };
  const midX = cuerpo.x + cuerpo.width / 2;
  const dBulbo = Math.min(cuerpo.width * 0.86, cuerpo.height * 0.36);
  const anchoTubo = dBulbo * 0.42;
  const tubo = { x: midX - anchoTubo / 2, y: cuerpo.y, width: anchoTubo, height: cuerpo.height - dBulbo * 0.72 };
  const bulbo = { x: midX - dBulbo / 2, y: cuerpo.y + cuerpo.height - dBulbo, width: dBulbo, height: dBulbo };

  const forma = new Path2D();
  forma.addPath(redondeado(tubo, anchoTubo / 2));
  elipse(forma, bulbo);
  ctx.fillStyle = c.tenue; ctx.fill(forma, "nonzero");
  ctx.strokeStyle = c.fuerte; ctx.lineWidth = 2.5; ctx.setLineDash([]); ctx.stroke(forma);

  ctx.beginPath();
  elipse(ctx, { x: bulbo.x + 4, y: bulbo.y + 4, width: bulbo.width - 8, height: bulbo.height - 8 });
  ctx.fillStyle = c.fuerte; ctx.fill();

  if (pct !== undefined) {
    const f = Math.max(0, Math.min(1, pct / 100));
    const hCol = tubo.height * f;
    const col = { x: tubo.x + 4, y: tubo.y + tubo.height - hCol, width: tubo.width - 8, height: hCol };
    if (hCol > 2) {
      ctx.fillStyle = c.fuerte; ctx.fill(redondeado(col, col.width / 2));
    }
    const et = `${redondear(pct)}%`;
    const w = anchoTexto(et, 18, 800, true);
    pintarTexto(ctx, et, midX - w / 2, r.y, { tamano: 18, peso: 800, color: c.fuerte, mono: true });
  } else {
    const w = anchoTexto("sin dato", 13, 600, true);
    pintarTexto(ctx, "sin dato", midX - w / 2, r.y + 3, { tamano: 13, peso: 600, color: t.pieTexto, mono: true });
  }
  ctx.strokeStyle = conAlfa(c.fuerte, 0.5); ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let k = 1; k <= 4; k++) {
    const yy = tubo.y + (tubo.height * k) / 5;
    ctx.moveTo(tubo.x + 3, yy);
    ctx.lineTo(tubo.x + tubo.width * 0.45, yy);
  }
  ctx.stroke();

  if (rotulo !== null) {
    const w = anchoTexto(rotulo, 15, 700);
    pintarTexto(ctx, rotulo, midX - w / 2, r.y + r.height - 18, { tamano: 15, peso: 700, color: t.cuerpoTexto });
  }
}

function redondear(v: number): number {
  return Math.sign(v) * Math.round(Math.abs(v));
}

function parrilla(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): void {
  const p = objeto(e.parrilla);
  const celdas = cadenas(p?.celdas);
  if (celdas.length === 0) return;
  const cols = Math.max(1, Math.trunc(num(p?.columnas) ?? 3));
  const filas = Math.ceil(celdas.length / cols);
  const r = cajaDe(e);
  const c = tonos(e, t);
  ctx.fillStyle = c.fuerte; ctx.fill(redondeado(r, 8));
  const pad = 9;
  const interior = { x: r.x + pad, y: r.y + pad, width: r.width - pad * 2, height: r.height - pad * 2 };
  const wCel = (interior.width - (cols - 1) * pad) / cols;
  const hCel = (interior.height - (filas - 1) * pad) / filas;
  const card = rolDe(t, "card").relleno;
  celdas.forEach((texto, i) => {
    const caja = { x: interior.x + (i % cols) * (wCel + pad), y: interior.y + Math.trunc(i / cols) * (hCel + pad), width: wCel, height: hCel };
    ctx.fillStyle = card; ctx.fill(redondeado(caja, 4));
    textoCentrado(ctx, t, texto, { x: caja.x + 6, y: caja.y + 4, width: caja.width - 12, height: caja.height - 8 },
      num(p?.tam) ?? 15, 700, card);
  });
}

export function pintarDidactico(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema): boolean {
  const rol = el.rol(e);
  if (!ROLES_DIDACTICOS.includes(rol)) return false;
  ctx.save();
  if (rol === "circulo") circulo(ctx, e, t);
  else if (rol === "momentum") momentum(ctx, e, t);
  else if (rol === "termometro") termometro(ctx, e, t);
  else parrilla(ctx, e, t);
  ctx.restore();
  return true;
}
