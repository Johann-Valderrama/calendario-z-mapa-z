import type { Punto, Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { caminoRedondeado, montserrat, renglon } from "../pintor-extra";
import { conAlfa, rolDe, type Tema } from "../tema";
import {
  centros, curvaRegreso, error, k, NOMBRES, nuevoVivo, puntoPulso, radio, SUBTITULOS, zonaCorrer, zonaGrafo,
  zonaRegreso, zonaReiniciar, zonaRiel, type Vivo,
} from "./lazo";

export interface Tonos { tenue: string; medio: string; fuerte: string }

const redondeado = (r: Rect, radio: number): Path2D => caminoRedondeado(r.x, r.y, r.width, r.height, radio);

function circulo(c: Punto, r: number): Path2D {
  const p = new Path2D();
  p.ellipse(c.x, c.y, Math.abs(r), Math.abs(r), 0, 0, Math.PI * 2);
  return p;
}

const tinte = (t: Tema, nombre: string, otro: string) =>
  Object.prototype.hasOwnProperty.call(t.tintes, nombre) ? t.tintes[nombre].filo : otro;

export const porCiento = (x: number): number => Math.round(x * 100);

export function mensaje(v: Vivo): string {
  const err = porCiento(error(v));
  if (v.corriendo && v.caliente === 3) return err > 0 ? `error = ${err} → ` + (v.regreso ? "REGRESA" : "…no hay por dónde regresar") : "error = 0 → LLEGÓ";
  if (v.terminado) {
    return v.veredicto === "LLEGÓ"
      ? `los nodos no cambiaron; lo que corrió por ellos, sí · ${v.vueltas} vuelta` + (v.vueltas === 1 ? "" : "s")
      : "mismos nodos, una flecha menos: entregó lo que salió, no lo que se pidió";
  }
  return v.seg < 0 ? "mapa (quieto) · pulsa CORRER" : "";
}

export const rotuloCorrer = (v: Vivo): string => (v.corriendo ? "corriendo…" : "▶ CORRER");
export const rotuloRegreso = (v: Vivo): string => "flecha de regreso: " + (v.regreso ? "SÍ" : "NO");
export const rotuloCurva = (v: Vivo): string =>
  v.regreso ? "la flecha de REGRESO · sin ella no hay ciclo" : "sin flecha de regreso · esto es un DAG";

function flecha(ctx: CanvasRenderingContext2D, punta: Punto, d: Punto, color: string, s: number) {
  const n = { x: -d.y, y: d.x }, l = 11 * s;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(punta.x, punta.y);
  ctx.lineTo(punta.x - d.x * l + n.x * l * 0.55, punta.y - d.y * l + n.y * l * 0.55);
  ctx.lineTo(punta.x - d.x * l - n.x * l * 0.55, punta.y - d.y * l - n.y * l * 0.55);
  ctx.closePath();
  ctx.fill();
}

function boton(ctx: CanvasRenderingContext2D, r: Rect, texto: string, relleno: string, colorTexto: string,
  borde: string | null, apagado: boolean, s: number) {
  const camino = redondeado(r, 10 * s);
  ctx.fillStyle = conAlfa(relleno, apagado ? 0.45 : 1);
  ctx.fill(camino);
  if (borde !== null) { ctx.strokeStyle = borde; ctx.lineWidth = 2 * s; ctx.stroke(camino); }
  renglon(ctx, texto, montserrat(800, 14 * s), colorTexto, r.x, r.y + r.height / 2 - 9 * s, r.width, "center");
}

export function pintarLazo(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, vivo: Vivo | undefined, valor: number,
  tn: Tonos, escalaSombra: number): void {
  const v = vivo ?? nuevoVivo(valor);
  v.referencia = valor;
  const { tenue, medio, fuerte } = tn;
  const ambar = tinte(t, "ambar", fuerte), rojo = tinte(t, "rojo", "#ff0000"), verde = tinte(t, "verde", "#00ff00");
  const s = k(e);
  const c = centros(e), r = radio(e);

  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 3 * s; ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const a = { x: c[i].x + r, y: c[i].y }, b = { x: c[i + 1].x - r, y: c[i + 1].y };
    const viva = v.corriendo && v.seg === (i < 3 ? i : 4);
    const color = viva ? ambar : conAlfa(medio, 0.55);
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    flecha(ctx, b, { x: 1, y: 0 }, color, s);
  }

  {
    const { ini, fin, ctrl } = curvaRegreso(e);
    const viva = v.corriendo && v.seg === 3;
    const color = !v.regreso ? conAlfa(medio, 0.22) : viva ? ambar : fuerte;
    ctx.strokeStyle = color;
    ctx.setLineDash(v.regreso ? [12 * s, 9 * s] : [3 * s, 9 * s]);
    ctx.beginPath(); ctx.moveTo(ini.x, ini.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, fin.x, fin.y); ctx.stroke();
    ctx.setLineDash([]);
    if (v.regreso) flecha(ctx, fin, { x: 0, y: -1 }, color, s);
    renglon(ctx, rotuloCurva(v), montserrat(700, 13 * s), v.regreso ? ambar : t.pieTexto,
      c[1].x - 40, ini.y + r * 1.1 + 10 * s, c[3].x - c[1].x + 80, "center");
  }

  c.forEach((ctr, i) => {
    const caliente = i === v.caliente && (v.corriendo || v.terminado);
    const llego = i === 4 && v.terminado && v.veredicto === "LLEGÓ";
    const nodo = circulo(ctr, r);
    ctx.fillStyle = llego ? conAlfa(verde, 0.18) : caliente ? conAlfa(ambar, 0.18) : tenue;
    ctx.fill(nodo);
    ctx.strokeStyle = llego ? verde : caliente ? ambar : fuerte;
    ctx.lineWidth = (caliente || llego ? 5 : 3.5) * s;
    ctx.stroke(nodo);
    renglon(ctx, NOMBRES[i], montserrat(800, 15 * s), t.tituloTexto, ctr.x - r, ctr.y - 16 * s, r * 2, "center");
    renglon(ctx, SUBTITULOS[i], montserrat(600, 11 * s), t.pieTexto, ctr.x - r, ctr.y + 6 * s, r * 2, "center");
  });

  if (v.corriendo && v.seg >= 0) {
    const q = puntoPulso(e, v.seg, v.t);
    ctx.shadowColor = conAlfa(ambar, 0.9);
    ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    ctx.shadowBlur = 12 * s * escalaSombra;
    ctx.fillStyle = ambar;
    ctx.fill(circulo(q, 9 * s));
    ctx.shadowColor = "rgba(0,0,0,0)"; ctx.shadowBlur = 0;
  }

  const g = zonaGrafo(e);
  const err = porCiento(error(v));
  renglon(ctx, mensaje(v), montserrat(700, 13 * s), v.terminado && v.veredicto !== "LLEGÓ" ? rojo : t.pieTexto, g.x, g.y, g.width, "center");

  const rl = zonaRiel(e);
  const maxY = rl.y + rl.height, midX = rl.x + rl.width / 2;
  const pista = redondeado(rl, 8);
  ctx.fillStyle = rolDe(t, "sticky").relleno;
  ctx.fill(pista);
  const hRes = rl.height * v.resultado;
  ctx.save();
  ctx.clip(pista);
  ctx.fillStyle = conAlfa(medio, 0.75);
  ctx.fillRect(rl.x, maxY - hRes, rl.width, hRes);
  ctx.restore();
  ctx.strokeStyle = conAlfa(medio, 0.45); ctx.lineWidth = 2;
  ctx.stroke(pista);
  const yRef = maxY - rl.height * v.referencia;
  ctx.strokeStyle = ambar; ctx.lineWidth = 4 * s;
  ctx.beginPath(); ctx.moveTo(rl.x - 8 * s, yRef); ctx.lineTo(rl.x + rl.width + 8 * s, yRef); ctx.stroke();
  if (err > 0) {
    ctx.strokeStyle = rojo; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(midX, yRef); ctx.lineTo(midX, maxY - hRes); ctx.stroke();
  }

  const cx = rl.x + rl.width + 18 * s, cw = el.x(e) + el.ancho(e) - 16 - cx;
  const filas: [string, string, string][] = [
    ["referencia", String(porCiento(v.referencia)), ambar],
    ["resultado", String(porCiento(v.resultado)), t.tituloTexto],
    ["error", String(err), err > 0 ? rojo : verde],
    ["vueltas", String(v.vueltas), t.tituloTexto],
    ["veredicto", v.veredicto === "" ? "—" : v.veredicto,
      v.veredicto === "LLEGÓ" ? verde : v.veredicto === "" ? t.pieTexto : rojo],
  ];
  let y = rl.y;
  const dy = Math.min(56 * s, rl.height / 5);
  for (const [nombre, val, col] of filas) {
    renglon(ctx, nombre.toUpperCase(), montserrat(600, 11 * s), t.pieTexto, cx, y, cw, "left");
    renglon(ctx, val, montserrat(800, (nombre === "veredicto" ? 13 : 22) * s), col, cx, y + 24 * s, cw, "left");
    y += dy;
  }

  boton(ctx, zonaCorrer(e), rotuloCorrer(v), fuerte, t.lienzo, null, v.corriendo, s);
  boton(ctx, zonaRegreso(e), rotuloRegreso(v), t.lienzo, v.regreso ? fuerte : t.pieTexto, v.regreso ? fuerte : medio, false, s);
  boton(ctx, zonaReiniciar(e), "reiniciar", t.lienzo, t.pieTexto, medio, false, s);
  ctx.restore();
}
