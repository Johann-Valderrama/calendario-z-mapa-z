import { el, num, type Elemento, type Json } from "../modelo";


const cadena = (v: Json | undefined) => (typeof v === "string" ? v : undefined);

export const lineasCodigo = (e: Elemento): string[] => (cadena(e.code) ?? "").split("\n");

export const etiquetaLenguaje = (e: Elemento): string => (cadena(e.language) ?? "").toUpperCase();

export interface EstiloCodigo { peso: number; tamano: number; cursiva: boolean; espaciado: number }

export function estiloCodigo(e: Elemento): EstiloCodigo {
  const s = typeof e.style === "object" && e.style !== null && !Array.isArray(e.style) ? e.style : {};
  return { peso: num(s.weight) ?? 500, tamano: num(s.size) ?? 16, cursiva: s.italic === true, espaciado: num(s.letterSpacing) ?? 0 };
}

export const altoLineaCodigo = (tamano: number) => tamano * 1.5;
export const baseCodigo = (y: number, i: number, tamano: number) => y + 18 + i * altoLineaCodigo(tamano) + tamano * 0.8;

export function rutaHtmlLocal(e: Elemento): string | undefined {
  const u = el.tipo(e) === "embed" ? cadena(e.url) : undefined;
  if (u === undefined || !u.startsWith("doc:")) return undefined;
  const ruta = u.slice(4);
  const nombre = ruta.split("#")[0];
  const ext = nombre.includes(".") ? nombre.slice(nombre.lastIndexOf(".") + 1).toLowerCase() : "";
  return ext === "html" || ext === "htm" ? ruta : undefined;
}

export const cabeceraHtml = (ancho: number) => ancho * (48 / 1440);

export const nombreHtml = (e: Elemento): string => cadena(e.name) ?? "HTML interactivo";

export const urlEmbed = (e: Elemento): string => cadena(e.url) ?? "";
