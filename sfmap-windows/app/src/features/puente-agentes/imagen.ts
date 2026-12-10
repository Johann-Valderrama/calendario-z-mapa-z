import { LIMITE_IMAGEN_BYTES, revisarImagen } from "../modelo";

export interface PedidoImagen { ruta?: string; svg?: string; datos?: string; mime?: string }
export interface Natural { width: number; height: number }
export type Analisis = { tipo: "svg"; svg: string; natural: Natural } | { tipo: "datos"; src: string; natural: Natural };
export interface FalloImagen { campo: string; esperado: string; recibido?: unknown }

const FUENTES = ["ruta", "svg", "datos"] as const;
const MIMES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const LADO_MAX = 20000;
const MB = (n: number) => `${Math.round(n / (1024 * 1024))} MiB`;

const bytesDeTexto = (s: string) => new TextEncoder().encode(s).length;

function numeroPx(v: string | undefined): number | undefined {
  const m = v?.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/);
  return m ? Number(m[1]) : undefined;
}

function atributo(tag: string, nombre: string): string | undefined {
  return tag.match(new RegExp(`\\s${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((x) => x !== undefined);
}

/** Lo que vuelve un SVG peligroso como imagen: scripts, manejadores de eventos, objetos externos o referencias fuera del archivo. */
export function peligroDeSvg(svg: string): string | null {
  if (/<script\b/i.test(svg)) return "trae <script>";
  if (/<foreignObject\b/i.test(svg)) return "trae <foreignObject>";
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(svg)) return "trae <!DOCTYPE> o <!ENTITY>";
  if (/\son[a-z]+\s*=/i.test(svg)) return "trae un manejador de eventos (on…=)";
  if (/javascript:/i.test(svg)) return "trae javascript:";
  if (/@import\b/i.test(svg)) return "trae @import";
  for (const m of svg.matchAll(/(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const v = (m[1] ?? m[2] ?? "").trim();
    if (!v.startsWith("#") && !/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(v)) return `referencia externa (href="${v.slice(0, 60)}")`;
  }
  for (const m of svg.matchAll(/url\(\s*['"]?([^'")\s]*)/gi)) {
    if (!m[1].startsWith("#")) return `referencia externa (url(${m[1].slice(0, 60)}))`;
  }
  return null;
}

/** Tamaño natural de un SVG: width y height en px, o el viewBox (con una sola medida, la otra sale de su proporción). */
export function tamanoDeSvg(svg: string): Natural | null {
  const tag = svg.match(/<svg\b[^>]*>/i)?.[0];
  if (!tag) return null;
  const w = numeroPx(atributo(tag, "width")), h = numeroPx(atributo(tag, "height"));
  const vb = atributo(tag, "viewBox")?.trim().split(/[\s,]+/).map(Number);
  const caja = vb && vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0 ? { w: vb[2], h: vb[3] } : null;
  let n: Natural | null = null;
  if (w && h) n = { width: w, height: h };
  else if (caja && w) n = { width: w, height: (w * caja.h) / caja.w };
  else if (caja && h) n = { width: (h * caja.w) / caja.h, height: h };
  else if (caja) n = { width: caja.w, height: caja.h };
  if (!n || !(n.width > 0 && n.height > 0) || n.width > LADO_MAX || n.height > LADO_MAX) return null;
  return { width: Math.round(n.width * 100) / 100, height: Math.round(n.height * 100) / 100 };
}

/** El SVG con el tamaño natural escrito en su raíz y el xmlns, para que el navegador lo dibuje como imagen a ese tamaño. */
export function svgParaDibujar(svg: string, n: Natural): string {
  return svg.replace(/<svg\b([^>]*)>/i, (_t, attrs: string) => {
    let a = attrs.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
    if (!/\sxmlns\s*=/i.test(a)) a = ` xmlns="http://www.w3.org/2000/svg"${a}`;
    const cierre = a.endsWith("/") ? "/" : "";
    if (cierre) a = a.slice(0, -1);
    return `<svg width="${n.width}" height="${n.height}"${a}${cierre}>`;
  });
}

function binario(b64: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));

export function mimeDeBytes(b: Uint8Array): string | null {
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 6 && ascii(b, 0, 4) === "GIF8") return "image/gif";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  return null;
}

/** Ancho y alto leídos de la cabecera de un png, jpg, gif o webp. */
export function tamanoDeBytes(b: Uint8Array, mime: string): Natural | null {
  if (mime === "image/png" && b.length >= 24) return { width: u32be(b, 16), height: u32be(b, 20) };
  if (mime === "image/gif" && b.length >= 10) return { width: u16le(b, 6), height: u16le(b, 8) };
  if (mime === "image/webp" && b.length >= 30) {
    const t = ascii(b, 12, 4);
    if (t === "VP8 ") return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
    if (t === "VP8L") {
      const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
    }
    if (t === "VP8X") return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
    return null;
  }
  if (mime === "image/jpeg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: u16be(b, i + 7), height: u16be(b, i + 5) };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      i += 2 + u16be(b, i + 2);
    }
  }
  return null;
}

/** Revisa la fuente de una imagen del agente y saca su tamaño natural. `pre` es el camino del elemento (p. ej. `elementos[0]`). */
export function analizarImagen(p: PedidoImagen, pre: string, limite = LIMITE_IMAGEN_BYTES): Analisis | FalloImagen {
  const dadas = FUENTES.filter((k) => p[k] !== undefined);
  if (dadas.length !== 1) {
    return { campo: dadas.length ? `${pre}.${dadas[1]}` : pre, recibido: dadas.length ? dadas : undefined,
      esperado: "exactamente una fuente: `ruta` (archivo local), `svg` (el marcado SVG) o `datos` (base64 con su `mime`)" };
  }
  if (p.mime !== undefined && p.datos === undefined) return { campo: `${pre}.mime`, esperado: "`mime` solo va con `datos`; quítalo" };
  if (p.ruta !== undefined) {
    return { campo: `${pre}.ruta`, recibido: p.ruta, esperado: "una ruta que el servidor de Mapa Z pueda leer (llega aquí solo si no la resolvió); repite por el MCP o la API" };
  }
  if (p.svg !== undefined) {
    const svg = p.svg;
    if (bytesDeTexto(svg) > limite) return { campo: `${pre}.svg`, esperado: `un SVG de hasta ${MB(limite)}` };
    if (!/<svg\b/i.test(svg)) return { campo: `${pre}.svg`, esperado: "el marcado completo de un SVG, que empiece por <svg …> (o <?xml …?> y <svg …>)" };
    const peligro = peligroDeSvg(svg);
    if (peligro) return { campo: `${pre}.svg`, esperado: `un SVG sin scripts ni referencias fuera del archivo (este ${peligro}); quítalo y repite` };
    const natural = tamanoDeSvg(svg);
    if (!natural) return { campo: `${pre}.svg`, esperado: "un SVG con tamaño: width y height en px o un viewBox de 4 números en su etiqueta <svg>, de hasta 20000 por lado" };
    return { tipo: "svg", svg, natural };
  }
  const mime = p.mime;
  if (mime === undefined) return { campo: `${pre}.mime`, esperado: `el tipo de los datos: uno de ${MIMES.join(", ")}` };
  const datos = (p.datos as string).replace(/\s+/g, "");
  if (datos.startsWith("data:")) return { campo: `${pre}.datos`, esperado: "solo el base64, sin el prefijo data:…;base64," };
  const src = `data:${mime};base64,${datos}`;
  if (revisarImagen(src, limite) !== "ok") {
    const bytes = Math.floor((datos.length * 3) / 4);
    if (bytes > limite) return { campo: `${pre}.datos`, esperado: `una imagen de hasta ${MB(limite)}` };
    return { campo: `${pre}.datos`, esperado: `base64 válido de una imagen ${mime.slice(6)}` };
  }
  const b = binario(datos);
  const real = b && mimeDeBytes(b);
  if (!b || real !== mime) return { campo: `${pre}.mime`, recibido: mime, esperado: real ? `${real}: los datos son de ese tipo` : `base64 válido de una imagen ${mime.slice(6)}` };
  const natural = tamanoDeBytes(b, mime);
  if (!natural || !(natural.width > 0 && natural.height > 0)) return { campo: `${pre}.datos`, esperado: "una imagen cuya cabecera diga su ancho y su alto" };
  return { tipo: "datos", src, natural };
}

export const esFallo = (a: Analisis | FalloImagen): a is FalloImagen => "campo" in a;
