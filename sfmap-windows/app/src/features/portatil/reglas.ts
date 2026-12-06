import { cajaVisual, inflar, unionDe, TOPE_PIXELES, type Rect } from "../lienzo";
import { NOMBRE_APP } from "../marca";
import { el, ErrorSfmap, type Documento, type Elemento, type Json } from "../modelo";


export const MARGEN_PNG = 48;
export const ESCALA_PNG = 2;

export interface CajaPng { rect: Rect; ancho: number; alto: number; escala?: number }

export function cajaPng(elementos: readonly Elemento[], escala = ESCALA_PNG): CajaPng | null {
  const u = unionDe(elementos.map((e) => cajaVisual(e)));
  if (!u) return null;
  const rect = inflar(u, MARGEN_PNG);
  const ancho = Math.ceil(Math.max(1, Math.ceil(rect.width)) * escala);
  const alto = Math.ceil(Math.max(1, Math.ceil(rect.height)) * escala);
  return { rect, ancho, alto, escala };
}

export function cajaPngQueCabe(elementos: readonly Elemento[]): CajaPng | null {
  const c = cajaPng(elementos);
  if (!c || cabePng(c)) return c;
  let escala = Math.floor(ESCALA_PNG * Math.sqrt(TOPE_PIXELES / (c.ancho * c.alto)) * 100) / 100;
  for (; escala >= 0.1; escala = Math.round((escala - 0.01) * 100) / 100) {
    const d = cajaPng(elementos, escala)!;
    if (cabePng(d)) return d;
  }
  return null;
}

export const cabePng = (c: CajaPng): boolean => c.ancho > 0 && c.alto > 0 && c.ancho * c.alto < TOPE_PIXELES;

export const nombreDescarga = (nombre: string, plantilla: boolean): string => nombre + (plantilla ? " · plantilla" : "");

export const tituloDescarga = (plantilla: boolean): string => plantilla
  ? "Copia editable para compartir. Incluye las imágenes; los enlaces a documentos locales se omiten."
  : "Archivo editable con imágenes incluidas. No modifica tu lienzo.";

export const avisoDescarga = (omitidos: number): string =>
  omitidos === 0 ? "Archivo guardado" : `Archivo guardado · ${omitidos} enlaces locales omitidos`;

export const NO_GUARDADO = "No se ha guardado el lienzo actual. Resuelve el guardado y vuelve a importar.";

export function mensajeImportar(texto: string | null, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof ErrorSfmap && m.startsWith("JSON inválido")) {
    return "El archivo está dañado o no es un .sfmap: no se pudo leer su contenido.";
  }
  if (e instanceof ErrorSfmap && m.startsWith("No es un archivo Mapa Z compatible") && texto !== null) {
    try {
      const j = JSON.parse(texto) as Record<string, Json>;
      if (j && j.format === "sfmap" && j.version !== undefined && Number(j.version) !== 1) {
        return `Este archivo es de una versión de ${NOMBRE_APP} que esta app no conoce (versión ${String(j.version)}); solo abre la versión 1.`;
      }
    } catch { }
  }
  return m;
}

export const mensajeDe = (e: unknown): string => (e instanceof Error ? e.message : String(e)) || "Error desconocido";

export async function incrustarImagenes(doc: Documento, obtener: (src: string) => Promise<string>): Promise<Documento> {
  const els = Array.isArray(doc.elements) ? doc.elements : [];
  let cambio = false;
  const nuevos: Json[] = [];
  for (const e of els) {
    if (!e || typeof e !== "object" || Array.isArray(e) || el.tipo(e as Elemento) !== "image") { nuevos.push(e); continue; }
    const src = (e as Elemento).src;
    if (typeof src !== "string") throw new ErrorSfmap("Imagen sin recurso", String((e as Elemento).id));
    if (src.startsWith("data:image/")) { nuevos.push(e); continue; }
    nuevos.push({ ...(e as Elemento), src: await obtener(src) });
    cambio = true;
  }
  return cambio ? { ...doc, elements: nuevos } : doc;
}

export const NO_SE_INCLUYE = "No se pudo incluir una imagen. El archivo original debe estar disponible.";
