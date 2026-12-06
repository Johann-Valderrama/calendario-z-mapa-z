import type { Lienzo } from "../lienzo";
import { editorAbierto } from "../editor-texto";
import { marcadosPorLaGoma } from "../goma";
import { hoverActual } from "../seleccion";
import { pulsadoEn } from "./conductor";

const HERRAMIENTA_ORIGINAL: Record<string, string> = { seleccionar: "select" };

function gesto(l: Lienzo): string {
  if (!l.hayGesto) return "ninguno";
  if (l.herramienta === "eraser") return `borrar(marcados: ${marcadosPorLaGoma().size})`;
  const h = hoverActual(l);
  if (h?.puerto) {
    const p = pulsadoEn(), q = l.puntero?.pantalla;
    const movio = !!p && !!q && Math.hypot(q.x - p.x, q.y - p.y) > 6;
    return `conectando(de: ${h.id}, puerto: ${h.puerto}, movio: ${movio})`;
  }
  return "arrastre";
}

export function estadoParaSonda(l: Lienzo): string {
  const h = hoverActual(l);
  const hover = h ? `${h.id}:${h.puerto ?? "—"}` : "—";
  return `gesto=${gesto(l)} herramienta=${HERRAMIENTA_ORIGINAL[l.herramienta] ?? l.herramienta} sel=${l.seleccion.tamano} `
    + `hover=${hover} elementos=${l.elementos.length} editor=${editorAbierto(l) ?? "—"}`;
}
