import type { EstiloTexto } from "../modelo";
import { medidorCanvas } from "../edicion";
import { fuenteCss } from "../pintor-texto";
import type { MedidorTexto } from "./texto";

let ctx: CanvasRenderingContext2D | null = null;
const naturales = new Map<string, number>();

export function altoNatural(e: EstiloTexto): number {
  const llave = `${e.family}|${e.weight}|${e.italic === true}`;
  let k = naturales.get(llave);
  if (k === undefined) {
    ctx ??= document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    ctx.font = fuenteCss(e.family, e.weight, 1000, e.italic === true);
    const m = ctx.measureText("Mg");
    k = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 1000;
    if (!Number.isFinite(k) || k <= 0) k = 1.2;
    naturales.set(llave, k);
  }
  return e.size * k;
}

const altoLinea = (e: EstiloTexto) => (e.lineHeight !== undefined ? e.size * e.lineHeight : altoNatural(e));

const cortar: MedidorTexto["cortar"] = (texto, e, maxAncho) => {
  const r = medidorCanvas.cortar(texto, e, maxAncho);
  return { ...r, alto: r.lineas.length * altoLinea(e) };
};

const ajustar: MedidorTexto["ajustar"] = (texto, e, { maxAncho, maxAlto, minTamano = 8 }) => {
  let tam = e.size;
  let r = cortar(texto, e, maxAncho);
  while (r.alto > maxAlto && tam - 1 >= minTamano) {
    tam -= 1;
    r = cortar(texto, { ...e, size: tam }, maxAncho);
  }
  return { lineas: r.lineas, alto: r.alto, tamano: tam };
};

export const medidorTexto: MedidorTexto = { cortar, ajustar, medir: medidorCanvas.medir, altoNatural };
