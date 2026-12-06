import { el, type Elemento } from "../modelo";
import { caja, cajaVisual, inflar, renderizarAImagen, unionDe, type ImagenRender, type Rect } from "../lienzo";
import { cajaCamino } from "../pintor-conector";
import { temaDe } from "../tema";
import { pintarCantoHundido } from "./canto";

export const MARGEN_PAGINA = 60;

export function limitesPagina(elementos: readonly Elemento[]): Rect | null {
  const cajas: Rect[] = [];
  for (const e of elementos) {
    const t = el.tipo(e);
    if (t !== "connector" && (caja(e).width > 0 || t === "text")) cajas.push(cajaVisual(e));
  }
  for (const e of elementos) {
    if (el.tipo(e) !== "connector" || !Array.isArray(e.points) || e.points.length < 2) continue;
    const c = cajaCamino(e);
    if (c) cajas.push(c);
  }
  const u = unionDe(cajas);
  return u ? inflar(u, MARGEN_PAGINA) : null;
}

export interface OpcionesExportarPagina {
  zoom?: number;
  escala?: number;
  tema?: unknown;
}

export async function exportarPagina(elementos: readonly Elemento[], op: OpcionesExportarPagina = {}): Promise<ImagenRender | null> {
  const rect = limitesPagina(elementos);
  if (!rect) return null;
  const img = await renderizarAImagen(elementos, { zoom: op.zoom, escala: op.escala, tema: op.tema, rect });
  const ctx = img.canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(img.escala, 0, 0, img.escala, 0, 0);
    pintarCantoHundido(ctx, img.canvas.width / img.escala, img.canvas.height / img.escala, temaDe(op.tema).nombre === "oscuro");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  return img;
}
