import { caminoTinta, diametro, trazarCamino, type PuntoTinta } from "../tinta";
import { aPngBytes, lienzoNuevo, resolverRuta, textoABytes, unir, type Entorno } from "./salida";

export const MARGEN = 14;
export const TOPE_PX = 12000;
export const TINTA = "rgb(23,23,28)";
export const MARCADOR = "rgb(255,184,36)";
const MOTORES_WEB = ["web-pf", "web-v4"] as const;

export interface Trazo { x: number; y: number; grosor: number; marcador: boolean; puntos: PuntoTinta[] }
export interface Caso { nombre: string; grupo: string; nota: string; trazos: Trazo[] }
export interface Marco { minX: number; minY: number; ancho: number; alto: number }
type Json = Record<string, unknown>;
type Poligonos = Record<string, { x: number; y: number }[][]>;

const num = (v: unknown, defecto: number): number => (typeof v === "number" && Number.isFinite(v) ? v : defecto);
const lista = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);

export function leerFixture(texto: string): Caso[] {
  let j: Json;
  try { j = JSON.parse(texto) as Json; } catch { return []; }
  return lista(j.casos).map((c) => ({
    nombre: typeof c.nombre === "string" ? c.nombre : "?",
    grupo: typeof c.grupo === "string" ? c.grupo : "?",
    nota: typeof c.nota === "string" ? c.nota : "",
    trazos: lista(c.trazos).map((t) => ({
      x: num(t.x, 0), y: num(t.y, 0), grosor: num(t.size, 4), marcador: t.highlighter === true,
      puntos: lista(t.puntos).map((p) => ({
        x: num(p.x, 0), y: num(p.y, 0), p: num(p.pressure, 0.5), ix: num(p.tiltX, 0), iy: num(p.tiltY, 0), t: num(p.t, -1),
      })),
    })),
  }));
}

export function marcoDe(c: Caso): Marco {
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity, pad = MARGEN;
  for (const t of c.trazos) {
    pad = Math.max(pad, MARGEN + diametro({ grosor: t.grosor, marcador: t.marcador }));
    for (const q of t.puntos) {
      mnx = Math.min(mnx, t.x + q.x); mxx = Math.max(mxx, t.x + q.x);
      mny = Math.min(mny, t.y + q.y); mxy = Math.max(mxy, t.y + q.y);
    }
  }
  if (!Number.isFinite(mnx)) return { minX: 0, minY: 0, ancho: 40, alto: 40 };
  return { minX: mnx - pad, minY: mny - pad, ancho: Math.max(20, mxx - mnx + pad * 2), alto: Math.max(20, mxy - mny + pad * 2) };
}

export function largoDe(c: Caso): number {
  let l = 0;
  for (const t of c.trazos) for (let i = 1; i < t.puntos.length && t.puntos.length >= 2; i++) l += Math.hypot(t.puntos[i].x - t.puntos[i - 1].x, t.puntos[i].y - t.puntos[i - 1].y);
  return Math.max(1e-6, l);
}

interface Contexto { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; escala: number }

function contexto(m: Marco, escala: number): Contexto | null {
  const w = Math.round(m.ancho * escala), h = Math.round(m.alto * escala);
  if (!(w > 0 && h > 0 && w < TOPE_PX && h < TOPE_PX)) return null;
  const { canvas, ctx } = lienzoNuevo(w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.scale(escala, escala);
  ctx.translate(-m.minX, -m.minY);
  return { canvas, ctx, escala };
}

export function peso(c: Contexto): number {
  const d = c.ctx.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
  let suma = 0;
  for (let i = 1; i < d.length; i += 4) suma += (255 - d[i]) / 255;
  return suma / (c.escala * c.escala);
}

function pintarViejo(ctx: CanvasRenderingContext2D, t: Trazo, color: string): void {
  const pts = t.puntos;
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = t.marcador ? 0.35 : 1;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  let mn = 1, mx = 0;
  for (const q of pts) { mn = Math.min(mn, q.p); mx = Math.max(mx, q.p); }
  const varia = mx - mn > 0.03;
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.lineWidth = t.grosor * (varia ? 0.4 + pts[i].p * 1.2 : 1);
    ctx.beginPath();
    ctx.moveTo(t.x + pts[i].x, t.y + pts[i].y);
    ctx.lineTo(t.x + pts[i + 1].x, t.y + pts[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

function rellenar(ctx: CanvasRenderingContext2D, t: Trazo, camino: Path2D, trasladar: boolean): void {
  ctx.save();
  ctx.globalAlpha = t.marcador ? 0.35 : 1;
  ctx.fillStyle = t.marcador ? MARCADOR : TINTA;
  if (trasladar) ctx.translate(t.x, t.y);
  ctx.fill(camino, "nonzero");
  ctx.restore();
}

function caminoDe(puntos: readonly PuntoTinta[], t: Trazo): Path2D | null {
  const cam = caminoTinta(puntos, { grosor: t.grosor, marcador: t.marcador });
  if (!cam) return null;
  const p = new Path2D();
  trazarCamino(p, cam);
  return p;
}

export function pintarSfmap(ctx: CanvasRenderingContext2D, c: Caso): number {
  let geo = 0;
  for (const t of c.trazos) {
    const t0 = performance.now();
    const cam = caminoDe(t.puntos, t);
    geo += performance.now() - t0;
    if (cam) rellenar(ctx, t, cam, true);
  }
  return geo;
}

function pintarVivo(ctx: CanvasRenderingContext2D, c: Caso): void {
  for (const t of c.trazos) {
    const cam = caminoDe(t.puntos.map((q) => ({ ...q, x: q.x + t.x, y: q.y + t.y })), t);
    if (cam) rellenar(ctx, t, cam, false);
  }
}

function pintarPoligonos(ctx: CanvasRenderingContext2D, c: Caso, polis: { x: number; y: number }[][], suave: boolean): void {
  c.trazos.forEach((t, i) => {
    const p = polis[i];
    if (!p || p.length < 3) return;
    const cam = new Path2D();
    cam.moveTo(p[0].x, p[0].y);
    if (suave) {
      for (let k = 1; k < p.length; k++) {
        const a = p[k], b = p[(k + 1) % p.length];
        cam.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    } else {
      for (let k = 1; k < p.length; k++) cam.lineTo(p[k].x, p[k].y);
    }
    cam.closePath();
    rellenar(ctx, t, cam, true);
  });
}

const f = (n: number, d: number) => n.toFixed(d);
const rellenarA = (s: string, n: number) => s.padEnd(n);

export interface OpcionesBanco {
  carpeta: string;
  escala: number;
  solo: string | null;
  fixture: string;
  hoja: string[] | null;
  ab: string | null;
  semilla: bigint;
}

interface Fila { nombre: string; lienzos: Map<string, HTMLCanvasElement> }

export async function generarBanco(op: OpcionesBanco, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const lineas: string[] = [];
  const casos = leerFixture(await entorno.leerTexto(op.fixture).catch(() => ""));
  if (casos.length === 0) return { lineas: [`BANCO_ERROR sin casos en ${op.fixture}`], errores: [] };
  const web: Record<string, Poligonos> = {};
  for (const m of MOTORES_WEB) {
    try { web[m] = JSON.parse(await entorno.leerTexto(unir(op.carpeta, `contornos-${m}.json`))) as Poligonos; } catch { }
  }
  const resumen = ["caso\tlargo\tmotor\tancho_medio\tgeo_ms"];
  const vistos = casos.filter((c) => op.solo === null || c.nombre === op.solo);
  const hechos: Fila[] = [];
  for (const c of vistos) {
    const mk = marcoDe(c);
    const l = largoDe(c);
    let linea = `${rellenarA(c.nombre, 18)} ${f(l, 0).padStart(5)} u`;
    const lienzos = new Map<string, HTMLCanvasElement>();
    const png = async (motor: string, canvas: HTMLCanvasElement) => {
      await entorno.escribir(unir(op.carpeta, `${c.nombre}.${motor}.png`), await aPngBytes(canvas));
      lienzos.set(motor, canvas);
    };
    const sfmap = contexto(mk, op.escala);
    if (sfmap) {
      const ms = pintarSfmap(sfmap.ctx, c);
      await png("sfmap", sfmap.canvas);
      const a = peso(sfmap) / l;
      linea += `  sfmap=${f(a, 2)} (${f(ms, 2)}ms)`;
      resumen.push(`${c.nombre}\t${f(l, 1)}\tsfmap\t${f(a, 3)}\t${f(ms, 3)}`);
    }
    const vivo = contexto(mk, op.escala);
    if (vivo) { pintarVivo(vivo.ctx, c); await png("vivo", vivo.canvas); }
    const guardado = contexto(mk, op.escala);
    if (guardado) { pintarSfmap(guardado.ctx, c); await png("guardado", guardado.canvas); }
    const viejo = contexto(mk, op.escala);
    if (viejo) {
      for (const t of c.trazos) pintarViejo(viejo.ctx, t, t.marcador ? MARCADOR : TINTA);
      await png("viejo", viejo.canvas);
      const a = peso(viejo) / l;
      linea += `  viejo=${f(a, 2)}`;
      resumen.push(`${c.nombre}\t${f(l, 1)}\tviejo\t${f(a, 3)}\t`);
    }
    for (const m of MOTORES_WEB) {
      const polis = web[m]?.[c.nombre];
      const ctx = polis ? contexto(mk, op.escala) : null;
      if (!polis || !ctx) continue;
      pintarPoligonos(ctx.ctx, c, polis, m === "web-pf");
      await png(m, ctx.canvas);
      const a = peso(ctx) / l;
      linea += `  ${m}=${f(a, 2)}`;
      resumen.push(`${c.nombre}\t${f(l, 1)}\t${m}\t${f(a, 3)}\t`);
    }
    hechos.push({ nombre: c.nombre, lienzos });
    lineas.push(`BANCO ${linea}`);
  }
  if (op.hoja) lineas.push(...(await hojaDeContacto(op.carpeta, hechos, op.hoja, entorno)));
  if (op.ab) lineas.push(...(await componerAB(op.carpeta, hechos, op.ab, op.semilla, entorno)));
  lineas.push(`BANCO_OK ${op.carpeta} · ${casos.length} casos`);
  await entorno.escribir(unir(op.carpeta, "resumen.tsv"), textoABytes(resumen.join("\n")));
  return { lineas, errores: [] };
}

export async function hojaDeContacto(carpeta: string, casos: Fila[], motores: string[], entorno: Entorno): Promise<string[]> {
  const alturaFila = 200, etiqueta = 150, sep = 8, cabeza = 26, columna = 340;
  const filas: { nombre: string; imgs: HTMLCanvasElement[] }[] = [];
  for (const c of casos) {
    const imgs = motores.flatMap((m) => c.lienzos.get(m) ?? []);
    if (imgs.length > 0) filas.push({ nombre: c.nombre, imgs });
  }
  if (filas.length === 0) return [];
  const w = Math.trunc(etiqueta + motores.length * (columna + sep));
  const h = Math.trunc(cabeza + filas.length * (alturaFila + sep));
  const { canvas, ctx } = lienzoNuevo(w, h);
  ctx.fillStyle = "rgb(230,230,232)";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#000";
  ctx.font = '700 14px -apple-system, "Segoe UI", system-ui, sans-serif';
  motores.forEach((m, k) => ctx.fillText(m, etiqueta + k * (columna + sep) + 4, 18));
  filas.forEach((fila, k) => {
    const y = cabeza + k * (alturaFila + sep) + sep;
    ctx.fillStyle = "#000";
    ctx.font = '600 13px -apple-system, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(fila.nombre, 6, y + alturaFila / 2);
    fila.imgs.forEach((img, j) => {
      const x = etiqueta + j * (columna + sep);
      const a = Math.min(columna, img.width * (alturaFila / Math.max(1, img.height)));
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, columna, alturaFila);
      ctx.drawImage(img, x + (columna - a) / 2, y, a, alturaFila);
    });
  });
  await entorno.escribir(unir(carpeta, "hoja.png"), await aPngBytes(canvas));
  return [`BANCO_HOJA ${unir(carpeta, "hoja.png")} · ${filas.length} filas × ${motores.length} motores`];
}

const MOD64 = (1n << 64n) - 1n;
const PASO = 6364136223846793005n, SUMA = 1442695040888963407n;

export function monedero(semilla: bigint): () => boolean {
  let estado = (semilla * PASO + SUMA) & MOD64;
  return () => {
    estado = (estado * PASO + SUMA) & MOD64;
    return ((estado >> 33n) & 1n) === 1n;
  };
}

export async function componerAB(carpeta: string, casos: Fila[], par: string, semilla: bigint, entorno: Entorno): Promise<string[]> {
  const ms = par.split(",");
  if (ms.length !== 2) return ["BANCO_ERROR --ab pide dos motores"];
  const moneda = monedero(semilla);
  const clave: string[] = [];
  for (const c of casos) {
    const ia = c.lienzos.get(ms[0]);
    const ib = c.lienzos.get(ms[1]);
    if (!ia || !ib) continue;
    const volteado = moneda();
    const izq = volteado ? ib : ia, der = volteado ? ia : ib;
    const mIzq = volteado ? ms[1] : ms[0], mDer = volteado ? ms[0] : ms[1];
    const sep = 26, banda = 34;
    const w = Math.trunc(izq.width + der.width + sep);
    const h = Math.trunc(Math.max(izq.height, der.height) + banda);
    const { canvas, ctx } = lienzoNuevo(w, h);
    ctx.fillStyle = "rgb(237,237,240)";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(izq, 0, h - izq.height);
    ctx.drawImage(der, izq.width + sep, h - der.height);
    ctx.fillStyle = "#000";
    ctx.font = '600 20px -apple-system, "Segoe UI", system-ui, sans-serif';
    ctx.fillText("A", izq.width / 2 - 6, 25);
    ctx.fillText("B", izq.width + sep + der.width / 2 - 6, 25);
    await entorno.escribir(unir(carpeta, `${c.nombre}.ab.png`), await aPngBytes(canvas));
    clave.push(`${c.nombre}\tA=${mIzq}\tB=${mDer}`);
  }
  await entorno.escribir(unir(carpeta, "ab-clave.tsv"), textoABytes(clave.join("\n")));
  return [`BANCO_AB ${clave.length} laminas · clave en ${unir(carpeta, "ab-clave.tsv")}`];
}

const FIXTURE_POR_DEFECTO = "banco/trazos.json";

export async function ejecutarBanco(valores: Record<string, string>, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const cwd = await entorno.cwd();
  const carpeta = valores.carpeta ? resolverRuta(cwd, valores.carpeta) : unir(await entorno.temporal(), "banco-tinta");
  const escala = valores.escala ? Number(valores.escala) : 3;
  return generarBanco({
    carpeta,
    escala: Number.isFinite(escala) && escala > 0 ? escala : 3,
    solo: valores.solo ?? null,
    fixture: resolverRuta(cwd, valores.fixture ?? FIXTURE_POR_DEFECTO),
    hoja: valores.hoja ? valores.hoja.split(",") : null,
    ab: valores.ab ?? null,
    semilla: /^\d+$/.test(valores.semilla ?? "") ? BigInt(valores.semilla) : 7n,
  }, entorno);
}
