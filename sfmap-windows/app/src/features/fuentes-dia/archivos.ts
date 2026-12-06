import { cargarFiltro, filtroVacio, GDate, type DateKit, type FiltroTareas } from "../dia";
import type { EstadoHabitos, Lectura, Servicio } from "./tipos";

const ESTADOS = new Set(["hecho", "fallado"]);

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function marcasDelArchivo(texto: string, clave: string): EstadoHabitos["marcas"] | null {
  let a: unknown;
  try {
    a = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!esObjeto(a)) return null;
  if (a.actualizado != null && typeof a.actualizado !== "string") return null;
  if (a.pasos != null) {
    if (!esObjeto(a.pasos) || !Object.values(a.pasos).every((p) => Array.isArray(p) && p.every((x) => typeof x === "string"))) return null;
  }
  if (a.marcas == null) return {};
  if (!esObjeto(a.marcas)) return null;
  for (const dia of Object.values(a.marcas)) {
    if (!esObjeto(dia) || !Object.values(dia).every((e) => typeof e === "string" && ESTADOS.has(e))) return null;
  }
  return { ...((a.marcas[clave] as EstadoHabitos["marcas"] | undefined) ?? {}) };
}

export async function leerHabitos(srv: Servicio, kit: DateKit, ahora: () => Date, dia: Date): Promise<Lectura<EstadoHabitos>> {
  try {
    const a = await srv.archivo("habitos");
    if (a.estado === "ausente") return { fallo: `sin ${a.ruta}` };
    if (a.estado === "ilegible" || a.texto === null) return { fallo: "habitos.json ilegible" };
    const marcas = marcasDelArchivo(a.texto, GDate.formatDay(dia, kit.zona));
    if (marcas === null) return { fallo: "habitos.json ilegible" };
    return { valor: { marcas, escritoEn: a.mtimeMs === null ? null : new Date(a.mtimeMs) }, alDia: ahora() };
  } catch (e) {
    return { fallo: String(e) };
  }
}

export async function leerFiltro(srv: Servicio): Promise<{ filtro: FiltroTareas; mtimeMs: number | null }> {
  try {
    const a = await srv.archivo("filtro");
    return { filtro: cargarFiltro(a.estado === "ok" ? a.texto : null), mtimeMs: a.mtimeMs };
  } catch {
    return { filtro: filtroVacio(), mtimeMs: null };
  }
}
