import type { Elemento } from "../modelo";
import type { Lienzo } from "../lienzo";
import { acomodar, nodosDe, seOfrece, type Direccion } from "./algoritmo";

export { acomodar, esNodoDeLayout, rangoTopologico, redondear, seOfrece, SEPARACION_NODO, SEPARACION_RANGO,
  type Arista, type Direccion, type ResultadoAcomodo } from "./algoritmo";

export const bloqueadosDe = (sel: readonly Elemento[]): number => nodosDe(sel).bloqueados;

export const mensajeAcomodo = (movidos: number, bloqueados: number): string =>
  bloqueados > 0 ? `acomodadas ${movidos} · ${bloqueados} bloqueada${bloqueados > 1 ? "s" : ""}` : `acomodadas ${movidos}`;

export function acomodarSeleccion(l: Lienzo, direccion: Direccion = "LR"): { movidos: number; bloqueados: number } {
  const sel = new Set(l.seleccion.conjunto);
  let r = { movidos: 0, bloqueados: 0 };
  l.editar("acomodar", (els) => {
    const out = acomodar(els, sel, direccion);
    r = { movidos: out.movidos, bloqueados: out.bloqueados };
    return out.elementos;
  });
  window.dispatchEvent(new CustomEvent("sfmap:decir", {
    detail: { texto: mensajeAcomodo(r.movidos, r.bloqueados), error: false, manejado: false, origen: "acomodar" },
  }));
  return r;
}

export function activarAcomodar(_lienzo: Lienzo): void {}
