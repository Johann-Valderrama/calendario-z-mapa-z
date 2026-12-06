import type { EstiloTexto, Medidor } from "../modelo";
import { fuenteCss } from "../pintor-texto";

let ctxMedida: CanvasRenderingContext2D | null = null;
const cacheAncho = new Map<string, number>();

function contexto(): CanvasRenderingContext2D {
  if (!ctxMedida) ctxMedida = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  return ctxMedida;
}

function ponerFuente(ctx: CanvasRenderingContext2D, e: EstiloTexto): void {
  ctx.font = fuenteCss(e.family, e.weight, e.size, e.italic === true);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${e.letterSpacing ?? 0}px`;
}

export function medir(texto: string, e: EstiloTexto): number {
  if (texto === "") return 0;
  const llave = `${texto}|${e.family}|${e.weight}|${e.size}|${e.letterSpacing ?? 0}|${e.italic === true}`;
  const v = cacheAncho.get(llave);
  if (v !== undefined) return v;
  const ctx = contexto();
  ponerFuente(ctx, e);
  const w = ctx.measureText(texto).width;
  cacheAncho.set(llave, w);
  return w;
}

export function altoLinea(e: EstiloTexto): number {
  if (e.lineHeight !== undefined) return e.size * e.lineHeight;
  const ctx = contexto();
  ponerFuente(ctx, e);
  const m = ctx.measureText("Mg");
  const alto = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
  return Number.isFinite(alto) && alto > 0 ? alto : e.size * 1.2;
}

const SEPARADORES = new Set([" ", "\t", "-", "—", "–", "/"]);

function trocear(texto: string): string[] {
  const out: string[] = [];
  let actual = "";
  let enEspacio: boolean | null = null;
  for (const c of texto) {
    if (SEPARADORES.has(c)) {
      if (c === " " || c === "\t") {
        if (enEspacio === true) actual += c;
        else { if (actual) out.push(actual); actual = c; }
        enEspacio = true;
      } else {
        actual += c;
        out.push(actual); actual = ""; enEspacio = null;
      }
    } else {
      if (enEspacio === true) { out.push(actual); actual = ""; }
      actual += c;
      enEspacio = false;
    }
  }
  if (actual) out.push(actual);
  return out;
}

const esEspacio = (s: string) => s !== "" && [...s].every((c) => c === " " || c === "\t");

function partirPalabra(palabra: string, e: EstiloTexto, maxAncho: number): [string, string] {
  const cs = [...palabra];
  let lo = 1, hi = cs.length, mejor = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (medir(cs.slice(0, mid).join(""), e) <= maxAncho) { mejor = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return [cs.slice(0, mejor).join(""), cs.slice(mejor).join("")];
}

interface Maqueta { lineas: string[]; ancho: number; alto: number; altoLinea: number }

export function cortar(texto: string, e: EstiloTexto, maxAncho: number): Maqueta {
  const alto = altoLinea(e);
  const lineas: { texto: string; ancho: number }[] = [];
  for (const parrafo of texto.split("\n")) {
    if (parrafo === "") { lineas.push({ texto: "", ancho: 0 }); continue; }
    let actual = "";
    const volcar = () => {
      if (!actual) return;
      lineas.push({ texto: actual, ancho: medir(actual, e) });
      actual = "";
    };
    for (let pedazo of trocear(parrafo)) {
      if (actual === "" && esEspacio(pedazo)) continue;
      if (medir(actual + pedazo, e) <= maxAncho) { actual += pedazo; continue; }
      volcar();
      if (esEspacio(pedazo)) continue;
      while (medir(pedazo, e) > maxAncho) {
        const [cabeza, resto] = partirPalabra(pedazo, e, maxAncho);
        if (cabeza === "") break;
        lineas.push({ texto: cabeza, ancho: medir(cabeza, e) });
        pedazo = resto;
      }
      actual = pedazo;
    }
    volcar();
  }
  return { lineas: lineas.map((l) => l.texto), ancho: lineas.reduce((m, l) => Math.max(m, l.ancho), 0), alto: lineas.length * alto, altoLinea: alto };
}

export function ajustar(texto: string, e: EstiloTexto, caja: { maxAncho: number; maxAlto: number; minTamano?: number }) {
  const minTamano = caja.minTamano ?? 8;
  let tam = e.size;
  let m = cortar(texto, e, caja.maxAncho);
  while (m.alto > caja.maxAlto && tam - 1 >= minTamano) {
    tam -= 1;
    m = cortar(texto, { ...e, size: tam }, caja.maxAncho);
  }
  return { lineas: m.lineas, alto: m.alto, tamano: tam };
}

export const medidorCanvas: Medidor = { cortar, ajustar, medir };
