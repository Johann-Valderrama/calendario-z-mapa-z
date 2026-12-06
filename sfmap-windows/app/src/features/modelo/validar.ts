import { NOMBRE_APP } from "../marca";
import { esObjeto, lista, num, texto, type Json, type JsonObjeto } from "./json";
import {
  GEOMETRIA, LIMITE_BYTES, LIMITE_ELEMENTOS, LIMITE_IMAGEN_BYTES,
  VERSION_ENVOLTORIO, ZOOM_MAX, ZOOM_MIN,
} from "./reglas";


export interface OpcionesValidar {
  limiteBytes?: number;
  limiteElementos?: number;
  limiteImagenBytes?: number;
}

export type Resultado = { ok: true } | { ok: false; motivo: string; elemento?: string };

const falla = (motivo: string, elemento?: string): Resultado => ({ ok: false, motivo, elemento });

export function bytesUtf8(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

function pareceImagen(b: Uint8Array): boolean {
  const empieza = (...f: number[]) => f.every((v, i) => b[i] === v);
  const ascii = (o: number, s: string) => [...s].every((ch, i) => b[o + i] === ch.charCodeAt(0));
  return empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
    || empieza(0xff, 0xd8, 0xff)
    || ascii(0, "GIF87a") || ascii(0, "GIF89a")
    || (ascii(0, "RIFF") && ascii(8, "WEBP"))
    || ascii(0, "BM")
    || empieza(0x49, 0x49, 0x2a, 0x00) || empieza(0x4d, 0x4d, 0x00, 0x2a)
    || (ascii(4, "ftyp") && ["heic", "heix", "mif1", "avif"].some((t) => ascii(8, t)))
    || empieza(0x00, 0x00, 0x01, 0x00);
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function revisarImagen(src: string, limite = LIMITE_IMAGEN_BYTES): "ok" | "externa" | "danada" {
  if (!src.startsWith("data:image/")) return "externa";
  const coma = src.indexOf(",");
  if (coma < 0 || !src.slice(0, coma).includes(";base64")) return "danada";
  const b64 = src.slice(coma + 1);
  if (b64.length % 4 !== 0 || !BASE64.test(b64)) return "danada";
  const relleno = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  const bytes = (b64.length / 4) * 3 - relleno;
  if (bytes > limite) return "danada";
  let cab: Uint8Array;
  try {
    const bin = atob(b64.slice(0, 64));
    cab = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  } catch {
    return "danada";
  }
  return pareceImagen(cab) ? "ok" : "danada";
}

const noPortable = (e: JsonObjeto) =>
  e.type === "embed" || e.type === "html" || e.role === "html" || e.html !== undefined || e.role === "widget";

export function validarEnvoltorio(j: Json, bytes?: number, op: OpcionesValidar = {}): Resultado {
  const limBytes = op.limiteBytes ?? LIMITE_BYTES;
  const limEls = op.limiteElementos ?? LIMITE_ELEMENTOS;
  const limImg = op.limiteImagenBytes ?? LIMITE_IMAGEN_BYTES;

  if (bytes !== undefined && bytes > limBytes) return falla("El archivo supera 128 MB");
  if (!esObjeto(j)) return falla("No es un archivo Mapa Z compatible (versión 1)");
  const doc = j.document;
  const els = esObjeto(doc) ? lista(doc.elements) : undefined;
  if (j.format !== "sfmap" || num(j.version) !== VERSION_ENVOLTORIO || !esObjeto(doc) || !els || els.length > limEls) {
    return falla("No es un archivo Mapa Z compatible (versión 1)");
  }

  const ids = new Set<string>();
  for (const e of els) {
    if (!esObjeto(e)) return falla("Elementos sin identificador o duplicados");
    const id = texto(e.id);
    if (!id || ids.has(id) || texto(e.type) === undefined) {
      return falla("Elementos sin identificador o duplicados", id);
    }
    ids.add(id);
    for (const k of GEOMETRIA) {
      if (e[k] !== undefined) {
        const n = num(e[k]);
        if (n === undefined || !Number.isFinite(n)) return falla("Geometría inválida", id);
      }
    }
    if (e.type === "image") {
      const src = texto(e.src);
      const r = src === undefined ? "externa" : revisarImagen(src, limImg);
      if (r === "externa") return falla(`Hay imágenes externas. Exporta de nuevo con ${NOMBRE_APP} para incluirlas.`, id);
      if (r === "danada") return falla("Imagen dañada o demasiado grande", id);
    }
    if (noPortable(e)) {
      return falla("Los objetos HTML y widgets vivos no forman parte del formato portátil todavía", id);
    }
  }

  if (doc.camera !== undefined) {
    const c = esObjeto(doc.camera) ? doc.camera : {};
    for (const k of ["x", "y", "zoom"]) {
      const n = num(c[k]);
      if (n === undefined || !Number.isFinite(n)) return falla("Cámara inválida");
    }
    const zoom = num(c.zoom)!;
    if (zoom < ZOOM_MIN || zoom > ZOOM_MAX) return falla("Zoom inválido");
  }
  return { ok: true };
}
