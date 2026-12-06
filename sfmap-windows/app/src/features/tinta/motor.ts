
export interface PuntoTinta { x: number; y: number; p: number; ix: number; iy: number; t: number }

export interface OpcionesTinta { grosor: number; marcador: boolean }

export type ElementoCamino =
  | ["M", number, number] | ["L", number, number]
  | ["Q", number, number, number, number]
  | ["C", number, number, number, number, number, number]
  | ["Z"];


export const FACTOR_TAMANO = 1.25;
const TOPE_PRESION = 0.62;
const ANCHO_MIN = 0.20;
export const ANCHO_MAX = 1.26;
const CURVA_PRESION = 0.55;
const VEL_REF = 1500.0;
const VEL_PESO_CON_PRESION = 0.16;
const VEL_PESO_SIN_PRESION = 0.62;
const VEL_BASE_SIN_PRESION = 1.12;
const ENTRADA_LARGO_PLUMA = 0.5, ENTRADA_SUELO_PLUMA = 0.62;
const ENTRADA_LARGO_RATON = 1.1, ENTRADA_SUELO_RATON = 0.30;
const ENTRADA_LARGO_MARCA = 0.30, ENTRADA_SUELO_MARCA = 0.88;
const PLUMILLA_ALARGUE = 0.85;
const EPSILON_PRESION = 0.03;
const HZ_HEREDADO = 60.0;
const MAX_MUESTRAS = 6000;
const PULIDO = 0.5;
const PRESION_SALTO = 0.07;
const ESQUINA_GRADOS = 65.0;
const SEGMENTOS_TAPA = 16;

export function diametro(o: OpcionesTinta): number {
  const g = Math.max(0.5, o.grosor);
  return o.marcador ? g : g * FACTOR_TAMANO;
}

export function caminoTinta(entrada: readonly PuntoTinta[], o: OpcionesTinta): ElementoCamino[] | null {
  const d = diametro(o);
  const pts = saneados(entrada);
  if (pts.length === 0) return null;
  if (pts.length === 1) return disco(pts[0], o, d);

  let largoTotal = 0;
  for (let i = 1; i < pts.length; i++) largoTotal += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (largoTotal < 0.35 * d) {
    const c = { ...pts[0] };
    c.x = pts.reduce((s, q) => s + q.x, 0) / pts.length;
    c.y = pts.reduce((s, q) => s + q.y, 0) / pts.length;
    c.p = pts.reduce((s, q) => Math.max(s, q.p), 0);
    return disco(c, o, d);
  }

  const ns = nodos(pts, o, d);
  if (ns.length < 2) return disco(pts[0], o, d);

  const ms = muestrear(ns, paso(d));
  if (ms.length < 2) return disco(pts[0], o, d);
  pulirMuestras(ms, PULIDO * d, paso(d));
  const real = presionReal(pts);
  const largoEnt = o.marcador ? ENTRADA_LARGO_MARCA : (real ? ENTRADA_LARGO_PLUMA : ENTRADA_LARGO_RATON);
  const sueloEnt = o.marcador ? ENTRADA_SUELO_MARCA : (real ? ENTRADA_SUELO_PLUMA : ENTRADA_SUELO_RATON);
  aplicarEntradaYSalida(ms, largoEnt * d, sueloEnt);

  const borde = contorno(ms);
  if (borde.length < 3) return disco(pts[0], o, d);
  return caminoSuave(borde);
}

export function trazarCamino(ctx: CanvasRenderingContext2D | Path2D, cam: readonly ElementoCamino[]): void {
  for (const e of cam) {
    switch (e[0]) {
      case "M": ctx.moveTo(e[1], e[2]); break;
      case "L": ctx.lineTo(e[1], e[2]); break;
      case "Q": ctx.quadraticCurveTo(e[1], e[2], e[3], e[4]); break;
      case "C": ctx.bezierCurveTo(e[1], e[2], e[3], e[4], e[5], e[6]); break;
      case "Z": ctx.closePath(); break;
    }
  }
}


function saneados(e: readonly PuntoTinta[]): PuntoTinta[] {
  const out: PuntoTinta[] = [];
  for (const q0 of e) {
    const q = { ...q0 };
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
    if (!Number.isFinite(q.p)) q.p = 0.5;
    q.p = Math.min(1, Math.max(0, q.p));
    if (!Number.isFinite(q.ix)) q.ix = 0;
    if (!Number.isFinite(q.iy)) q.iy = 0;
    const u = out[out.length - 1];
    if (u && Math.abs(u.x - q.x) < 1e-9 && Math.abs(u.y - q.y) < 1e-9) {
      if (q.p > u.p) u.p = q.p;
      continue;
    }
    out.push(q);
  }
  return out;
}


interface Nodo { cx: number; cy: number; h: number; ux: number; uy: number; e: number }

export function presionReal(pts: readonly PuntoTinta[]): boolean {
  if (pts.length < 4) return false;
  let mn = Infinity, mx = -Infinity;
  for (const q of pts) { mn = Math.min(mn, q.p); mx = Math.max(mx, q.p); }
  return mx - mn > EPSILON_PRESION;
}

function nodos(pts: PuntoTinta[], o: OpcionesTinta, d: number): Nodo[] {
  const real = presionReal(pts);
  const lamPos = Math.max(0.35, 0.55 * d);
  const lamPre = Math.max(0.50, 0.90 * d);
  const lamVel = Math.max(0.80, 1.40 * d);

  const out: Nodo[] = [];
  let sx = pts[0].x, sy = pts[0].y;
  let pf = pts[0].p;
  let vf = 0.0;
  let tx = pts[0].ix, ty = pts[0].iy;

  for (let i = 0; i < pts.length; i++) {
    const q = pts[i];
    if (i > 0) {
      const dx = q.x - sx, dy = q.y - sy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const a = 1 - Math.exp(-dist / lamPos);
      sx += dx * a;
      sy += dy * a;

      const paso = Math.max(1e-6, dist);
      const salto = Math.min(1, Math.abs(q.p - pf) / PRESION_SALTO);
      const base = 1 - Math.exp(-paso / lamPre);
      pf += (q.p - pf) * (base + (1 - base) * salto * salto);
      tx += (q.ix - tx) * (1 - Math.exp(-paso / lamPre));
      ty += (q.iy - ty) * (1 - Math.exp(-paso / lamPre));

      const dt = intervalo(pts, i);
      const v = paso / Math.max(1e-4, dt);
      vf += (v - vf) * (1 - Math.exp(-paso / lamVel));
    } else {
      pf = q.p;
    }

    const u = Math.min(1, Math.max(0, pf / TOPE_PRESION));
    let f: number;
    if (o.marcador) f = 0.85 + 0.30 * u;
    else if (real) f = ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * respuesta(u);
    else f = ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * 0.5;

    const vn = Math.min(1, Math.max(0, vf / VEL_REF));
    if (o.marcador) f *= 1 - 0.08 * ese(vn);
    else if (real) f *= 1 - VEL_PESO_CON_PRESION * ese(vn);
    else f *= Math.max(0.42, VEL_BASE_SIN_PRESION - VEL_PESO_SIN_PRESION * ese(vn));

    let e = 1.0, ux = 1.0, uy = 0.0;
    const mag = Math.min(1, Math.sqrt(tx * tx + ty * ty));
    if (mag > 0.02 && !o.marcador) {
      e = 1 + PLUMILLA_ALARGUE * Math.pow(mag, 1.25);
      ux = tx / mag;
      uy = ty / mag;
    }
    out.push({ cx: sx, cy: sy, h: Math.max(0.05, 0.5 * d * f), ux, uy, e });
  }

  const ult = pts[pts.length - 1], n = out[out.length - 1];
  n.cx = ult.x; n.cy = ult.y;
  return out;
}

function intervalo(pts: PuntoTinta[], i: number): number {
  if (i <= 0) return 1 / HZ_HEREDADO;
  const a = pts[i - 1].t, b = pts[i].t;
  if (!(a >= 0 && b >= a)) return 1 / HZ_HEREDADO;
  return Math.max(1e-4, (b - a) / 1000);
}

export function respuesta(u: number): number {
  const s = u * u * (3 - 2 * u);
  return u * (1 - CURVA_PRESION) + s * CURVA_PRESION;
}

function ese(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}


interface Muestra { cx: number; cy: number; tx: number; ty: number; h: number; ux: number; uy: number; e: number; s: number }

const paso = (d: number) => Math.min(2.4, Math.max(0.5, d / 5));

function esquinas(n: Nodo[]): boolean[] {
  const e = new Array<boolean>(n.length).fill(false);
  if (n.length < 3) return e;
  const cosUmbral = Math.cos(ESQUINA_GRADOS * Math.PI / 180);
  for (let i = 1; i < n.length - 1; i++) {
    const ax = n[i].cx - n[i - 1].cx, ay = n[i].cy - n[i - 1].cy;
    const bx = n[i + 1].cx - n[i].cx, by = n[i + 1].cy - n[i].cy;
    const la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by);
    if (!(la > 1e-6 && lb > 1e-6)) continue;
    if (Math.min(la, lb) < 0.9) continue;
    if ((ax * bx + ay * by) / (la * lb) < cosUmbral) e[i] = true;
  }
  return e;
}

function muestrear(n: Nodo[], paso: number): Muestra[] {
  const out: Muestra[] = [];
  const esq = esquinas(n);

  let largo = 0.0;
  for (let i = 1; i < n.length; i++) largo += Math.hypot(n[i].cx - n[i - 1].cx, n[i].cy - n[i - 1].cy);
  const pasoReal = Math.max(paso, largo / MAX_MUESTRAS);

  let s = 0.0;
  let ux0 = 0, uy0 = 0, hayUltimo = false;

  for (let i = 0; i < n.length - 1; i++) {
    const p1x = n[i].cx, p1y = n[i].cy, p2x = n[i + 1].cx, p2y = n[i + 1].cy;
    const [p0x, p0y] = (i > 0 && !esq[i]) ? [n[i - 1].cx, n[i - 1].cy] : [2 * p1x - p2x, 2 * p1y - p2y];
    const [p3x, p3y] = (i + 2 < n.length && !esq[i + 1]) ? [n[i + 2].cx, n[i + 2].cy] : [2 * p2x - p1x, 2 * p2y - p1y];
    const [b1x, b1y, b2x, b2y] = controles(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y);

    const poli = Math.hypot(b1x - p1x, b1y - p1y) + Math.hypot(b2x - b1x, b2y - b1y) + Math.hypot(p2x - b2x, p2y - b2y);
    const k = Math.min(96, Math.max(1, Math.ceil(poli / pasoReal)));

    for (let j = 0; j <= k; j++) {
      if (i > 0 && j === 0 && !esq[i]) continue;
      const t = j / k;
      const u = 1 - t;
      const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      const cx = p1x * w0 + b1x * w1 + b2x * w2 + p2x * w3;
      const cy = p1y * w0 + b1y * w1 + b2y * w2 + p2y * w3;
      const d0 = 3 * u * u, d1 = 6 * u * t, d2 = 3 * t * t;
      let dx = (b1x - p1x) * d0 + (b2x - b1x) * d1 + (p2x - b2x) * d2;
      let dy = (b1y - p1y) * d0 + (b2y - b1y) * d1 + (p2y - b2y) * d2;
      let m = Math.sqrt(dx * dx + dy * dy);
      if (m < 1e-9) {
        dx = p2x - p1x; dy = p2y - p1y;
        m = Math.max(1e-9, Math.sqrt(dx * dx + dy * dy));
      }
      const vertice = j === 0 && i > 0 && esq[i];
      if (hayUltimo) {
        const paso2 = Math.hypot(cx - ux0, cy - uy0);
        if (paso2 < pasoReal * 0.25 && j !== k && !vertice) continue;
        s += paso2;
      }
      ux0 = cx; uy0 = cy; hayUltimo = true;

      const w = ese(t);
      const a = n[i], b = n[i + 1];
      out.push({
        cx, cy, tx: dx / m, ty: dy / m,
        h: a.h + (b.h - a.h) * w,
        ux: a.ux + (b.ux - a.ux) * w,
        uy: a.uy + (b.uy - a.uy) * w,
        e: a.e + (b.e - a.e) * w,
        s,
      });
    }
  }
  return out;
}

function controles(p0x: number, p0y: number, p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number):
  [number, number, number, number] {
  const a = 0.5;
  const d1 = Math.pow(Math.max(1e-9, Math.hypot(p1x - p0x, p1y - p0y)), a);
  const d2 = Math.pow(Math.max(1e-9, Math.hypot(p2x - p1x, p2y - p1y)), a);
  const d3 = Math.pow(Math.max(1e-9, Math.hypot(p3x - p2x, p3y - p2y)), a);
  const n1 = 3 * d1 * (d1 + d2);
  const n2 = 3 * d3 * (d3 + d2);
  return [
    (d1 * d1 * p2x - d2 * d2 * p0x + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1x) / n1,
    (d1 * d1 * p2y - d2 * d2 * p0y + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1y) / n1,
    (d3 * d3 * p1x - d2 * d2 * p3x + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2x) / n2,
    (d3 * d3 * p1y - d2 * d2 * p3y + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2y) / n2,
  ];
}


function pulirMuestras(ms: Muestra[], radio: number, paso: number): void {
  const k = Math.min(6, Math.round(radio / Math.max(1e-6, paso)));
  if (!(k >= 1 && ms.length >= 2 * k + 3)) return;

  const corte = new Array<boolean>(ms.length).fill(false);
  for (let i = 1; i < ms.length; i++) {
    const a = ms[i - 1], b = ms[i];
    const giro = Math.abs(Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
    if (giro > 0.3 && Math.hypot(b.cx - a.cx, b.cy - a.cy) < 0.5) corte[i] = true;
  }

  const peso: number[] = [];
  for (let j = 0; j <= k; j++) peso.push(Math.exp(-(j * j) / (2 * k * k / 4)));

  const cortePrevio = new Array<number>(ms.length).fill(0);
  const corteSiguiente = new Array<number>(ms.length).fill(ms.length - 1);
  let ultimo = 0;
  for (let i = 0; i < ms.length; i++) { if (corte[i]) ultimo = i; cortePrevio[i] = ultimo; }
  let proximo = ms.length - 1;
  for (let i = ms.length - 1; i >= 0; i--) {
    if (i + 1 < ms.length && corte[i + 1]) proximo = i;
    corteSiguiente[i] = proximo;
  }

  const out = ms.map((m) => ({ ...m }));
  for (let i = 0; i < ms.length; i++) {
    const lo = Math.max(i - k, cortePrevio[i]);
    const hi = Math.min(i + k, corteSiguiente[i]);
    const alcance = Math.min(i - lo, hi - i);
    if (alcance < 1) continue;
    const borde = Math.min(i, ms.length - 1 - i) / k;
    const mezcla = Math.min(1, borde);
    let sx = 0.0, sy = 0.0, sw = 0.0;
    for (let j = -alcance; j <= alcance; j++) {
      const w = peso[Math.abs(j)];
      sx += ms[i + j].cx * w; sy += ms[i + j].cy * w; sw += w;
    }
    out[i].cx = ms[i].cx + (sx / sw - ms[i].cx) * mezcla;
    out[i].cy = ms[i].cy + (sy / sw - ms[i].cy) * mezcla;
  }

  for (let i = 0; i < out.length; i++) {
    if (corte[i] || (i + 1 < out.length && corte[i + 1])) continue;
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)];
    const dx = b.cx - a.cx, dy = b.cy - a.cy;
    const m = Math.sqrt(dx * dx + dy * dy);
    if (m > 1e-9) { out[i].tx = dx / m; out[i].ty = dy / m; }
  }
  for (let i = 0; i < ms.length; i++) ms[i] = out[i];
}


function aplicarEntradaYSalida(ms: Muestra[], largo: number, suelo: number): void {
  const total = ms[ms.length - 1]?.s;
  if (total === undefined || !(total > 1e-6 && largo > 1e-6)) return;
  const l = Math.min(largo, total * 0.45);
  for (const m of ms) {
    const a = ese(Math.min(1, m.s / l));
    const b = ese(Math.min(1, (total - m.s) / l));
    m.h *= suelo + (1 - suelo) * Math.min(a, b);
  }
}


function soporte(m: Muestra, nx: number, ny: number): number {
  if (!(m.e > 1.0001)) return m.h;
  const r = Math.sqrt(m.e);
  const a = m.h * r, b = m.h / r;
  const cu = nx * m.ux + ny * m.uy;
  const cv = -nx * m.uy + ny * m.ux;
  return Math.sqrt(a * a * cu * cu + b * b * cv * cv);
}

type Pt = [number, number];

function contorno(ms: Muestra[]): Pt[] {
  const izq: Pt[] = [], der: Pt[] = [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    if (i > 0) {
      const a = ms[i - 1];
      const cruz = a.tx * m.ty - a.ty * m.tx;
      const punto = a.tx * m.tx + a.ty * m.ty;
      const giro = Math.atan2(cruz, punto);
      if (Math.abs(giro) > 0.3 && Math.hypot(m.cx - a.cx, m.cy - a.cy) < 0.5) {
        const pasos = Math.max(2, Math.trunc(Math.abs(giro) / 0.22));
        for (let k = 1; k < pasos; k++) {
          const ang = giro * k / pasos;
          const co = Math.cos(ang), si = Math.sin(ang);
          const tx = a.tx * co - a.ty * si, ty = a.tx * si + a.ty * co;
          const nx = -ty, ny = tx;
          const h = soporte(m, nx, ny);
          izq.push([m.cx + nx * h, m.cy + ny * h]);
          der.push([m.cx - nx * h, m.cy - ny * h]);
        }
      }
    }
    const nx = -m.ty, ny = m.tx;
    const h = soporte(m, nx, ny);
    izq.push([m.cx + nx * h, m.cy + ny * h]);
    der.push([m.cx - nx * h, m.cy - ny * h]);
  }
  return [...izq, ...tapa(ms[ms.length - 1], false), ...der.reverse(), ...tapa(ms[0], true)];
}

function tapa(m: Muestra, entrando: boolean): Pt[] {
  const nx = -m.ty, ny = m.tx;
  const [ax, ay] = entrando ? [-nx, -ny] : [nx, ny];
  const out: Pt[] = [];
  for (let k = 1; k < SEGMENTOS_TAPA; k++) {
    const ang = -Math.PI * k / SEGMENTOS_TAPA;
    const co = Math.cos(ang), si = Math.sin(ang);
    const dx = ax * co - ay * si;
    const dy = ax * si + ay * co;
    const h = soporte(m, dx, dy);
    out.push([m.cx + dx * h, m.cy + dy * h]);
  }
  return out;
}


function caminoSuave(p: Pt[]): ElementoCamino[] {
  const n = p.length;
  const medio = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = medio(p[n - 1], p[0]);
  const cam: ElementoCamino[] = [["M", m0[0], m0[1]]];
  for (let i = 0; i < n; i++) {
    const h = medio(p[i], p[(i + 1) % n]);
    cam.push(["Q", p[i][0], p[i][1], h[0], h[1]]);
  }
  cam.push(["Z"]);
  return cam;
}

const KAPPA = 0.5522847498307936;

function disco(q: PuntoTinta, o: OpcionesTinta, d: number): ElementoCamino[] {
  const u = Math.min(1, Math.max(0, q.p / TOPE_PRESION));
  const f = o.marcador ? 0.85 + 0.30 * u : Math.max(0.45, ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * respuesta(u));
  const r = Math.max(0.15, 0.5 * d * f);
  const cx = q.x, cy = q.y, k = r * KAPPA;
  return [
    ["M", cx + r, cy],
    ["C", cx + r, cy + k, cx + k, cy + r, cx, cy + r],
    ["C", cx - k, cy + r, cx - r, cy + k, cx - r, cy],
    ["C", cx - r, cy - k, cx - k, cy - r, cx, cy - r],
    ["C", cx + k, cy - r, cx + r, cy - k, cx + r, cy],
    ["Z"],
  ];
}
