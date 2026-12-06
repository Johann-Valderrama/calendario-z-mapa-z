import type { EstiloTexto, Medidor } from "../modelo";
import { fuenteCss } from "../pintor-texto";


export interface MedidasPrimitivas {
  ancho(texto: string, e: EstiloTexto): number;
  altoNatural(e: EstiloTexto): number;
}

export interface MedidorBarra extends Medidor {
  altoNatural(e: EstiloTexto): number;
}

const SEPARADORES = new Set([" ", "\t", "-", "—", "–", "/"]);
const esEspacio = (s: string) => s.length > 0 && [...s].every((c) => c === " " || c === "\t");

export function trocear(texto: string): string[] {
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

export function crearMedidor(m: MedidasPrimitivas): MedidorBarra {
  const altoLinea = (e: EstiloTexto) => (e.lineHeight !== undefined ? e.size * e.lineHeight : m.altoNatural(e));

  const partirPalabra = (palabra: string, e: EstiloTexto, maxAncho: number): [string, string] => {
    const cs = [...palabra];
    let lo = 1, hi = cs.length, mejor = 1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (m.ancho(cs.slice(0, mid).join(""), e) <= maxAncho) { mejor = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return [cs.slice(0, mejor).join(""), cs.slice(mejor).join("")];
  };

  const cortar: Medidor["cortar"] = (texto, e, maxAncho) => {
    const alto = altoLinea(e);
    const lineas: { texto: string; ancho: number }[] = [];
    for (const parrafo of texto.split("\n")) {
      if (parrafo === "") { lineas.push({ texto: "", ancho: 0 }); continue; }
      let actual = "";
      const volcar = () => {
        if (!actual) return;
        lineas.push({ texto: actual, ancho: m.ancho(actual, e) });
        actual = "";
      };
      for (let pedazo of trocear(parrafo)) {
        if (actual === "" && esEspacio(pedazo)) continue;
        if (m.ancho(actual + pedazo, e) <= maxAncho) { actual += pedazo; continue; }
        volcar();
        if (esEspacio(pedazo)) continue;
        while (m.ancho(pedazo, e) > maxAncho) {
          const [cabeza, resto] = partirPalabra(pedazo, e, maxAncho);
          if (cabeza === "") break;
          lineas.push({ texto: cabeza, ancho: m.ancho(cabeza, e) });
          pedazo = resto;
        }
        actual = pedazo;
      }
      volcar();
    }
    return { lineas: lineas.map((l) => l.texto), ancho: lineas.reduce((a, l) => Math.max(a, l.ancho), 0), alto: lineas.length * alto };
  };

  const ajustar: Medidor["ajustar"] = (texto, e, { maxAncho, maxAlto, minTamano = 8 }) => {
    let tam = e.size;
    let est = e;
    let r = cortar(texto, est, maxAncho);
    while (r.alto > maxAlto && tam - 1 >= minTamano) {
      tam -= 1;
      est = { ...e, size: tam };
      r = cortar(texto, est, maxAncho);
    }
    return { lineas: r.lineas, alto: r.alto, tamano: tam };
  };

  return { cortar, ajustar, medir: (t, e) => (t ? m.ancho(t, e) : 0), altoNatural: m.altoNatural };
}

export function primitivasCanvas(): MedidasPrimitivas {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) throw new Error("No hay contexto 2D para medir texto");
  const llave = (e: EstiloTexto) => `${e.family}|${e.weight}|${e.size}|${e.italic === true}`;
  const anchos = new Map<string, number>();
  const verticales = new Map<string, number>();
  const poner = (e: EstiloTexto) => {
    ctx.font = fuenteCss(e.family, e.weight, e.size, e.italic === true);
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${e.letterSpacing ?? 0}px`;
  };
  return {
    ancho(texto, e) {
      if (!texto) return 0;
      const k = `${texto}|${llave(e)}|${e.letterSpacing ?? 0}`;
      const v = anchos.get(k);
      if (v !== undefined) return v;
      poner(e);
      const w = ctx.measureText(texto).width;
      anchos.set(k, w);
      return w;
    },
    altoNatural(e) {
      const k = llave(e);
      const v = verticales.get(k);
      if (v !== undefined) return v;
      poner(e);
      const mt = ctx.measureText("Hg");
      const h = mt.fontBoundingBoxAscent + mt.fontBoundingBoxDescent;
      verticales.set(k, h);
      return h;
    },
  };
}
