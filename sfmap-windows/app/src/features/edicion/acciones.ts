import { el, type Elemento } from "../modelo";
import type { Lienzo } from "../lienzo";
import { duplicar } from "../seleccion";
import type { Movimiento } from "./orden";
import {
  agrupar, alternarCandado, aplicarDeltas, deltasAlinear, deltasDistribuir, desagrupar, ordenarZ,
  type EjeAlinear,
} from "./operaciones";

const seleccion = (l: Lienzo): Set<string> => new Set(l.seleccion.conjunto);

export const deshacer = (l: Lienzo) => l.deshacer();
export const rehacer = (l: Lienzo) => l.rehacer();

export function seleccionarTodo(l: Lienzo): void {
  l.seleccion.poner(l.elementos.map(el.id));
}

export function duplicarSeleccion(l: Lienzo): void {
  duplicar(l, l.seleccion.conjunto, { x: 24, y: 24 });
}

export function agruparSeleccion(l: Lienzo): void {
  const sel = seleccion(l);
  l.editar("agrupar", (els) => agrupar(els, sel));
}

export function desagruparSeleccion(l: Lienzo): void {
  const sel = seleccion(l);
  l.editar("desagrupar", (els) => desagrupar(els, sel));
}

export function alternarCandadoSeleccion(l: Lienzo): void {
  const r = alternarCandado(l.elementos, seleccion(l));
  if (r) l.editar(r.etiqueta, () => r.els);
}

export function ordenarSeleccion(l: Lienzo, mov: Movimiento): void {
  const r = ordenarZ(l.elementos, seleccion(l), mov);
  if (r) l.editar(r.etiqueta, () => r.els);
}

export function alinearSeleccion(l: Lienzo, eje: EjeAlinear): void {
  const sel = seleccion(l);
  l.editar("alinear", (els) => aplicarDeltas(els, deltasAlinear(els, sel, eje)));
}

export function distribuirSeleccion(l: Lienzo, horizontal: boolean): void {
  const sel = seleccion(l);
  l.editar("distribuir", (els) => aplicarDeltas(els, deltasDistribuir(els, sel, horizontal)));
}

export function seleccionados(l: Lienzo): Elemento[] {
  return l.elementos.filter((e) => l.seleccion.tiene(el.id(e)));
}

export function pedirEditarTexto(l: Lienzo): void {
  l.canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
}
