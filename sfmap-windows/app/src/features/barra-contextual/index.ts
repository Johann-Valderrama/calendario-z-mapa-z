import type { Lienzo } from "../lienzo";
import { BarraContextual } from "./barra";

export { BarraContextual } from "./barra";
export { registrarAccionBarra, accionBarra, type NombreAccion } from "./acciones-externas";
export { planDe, idsDe, type Pieza, type PiezaBoton, type Icono } from "./plan";
export { instalarCromo, aplicarVariables, variablesDe, iconoBisel, CSS as CSS_CROMO, RADIO, RADIO_CHICO, AIRE_CROMO, clampEscalaUI, clampAnchoLateral, fuenteQueCabe } from "./cromo";
export { ICONOS, svgIcono, interiorDe } from "./iconos";
export { Recientes, almacenLocal, TOPE_RECIENTES, ALTO as ALTO_ESPECTRO, ALTO_RECIENTES, cajasEspectro, colorEn, zona, hex, rgba, leer as leerColor, hsvARgb, type Caja, type Rgb, type Zona } from "./espectro";
export { pintarEspectro } from "./pintar-espectro";
export * as paletas from "./paletas";
export {
  apilar, reordenar, juntar, duplicar, borrar, agrupar, desagrupar, aplicarTipografia, remaquetar, aplicarParche, ponerColor, ponerTrazo,
  fijarAnclaje, type Movimiento, type Tipografia,
} from "./acciones";
export { crearMedidor, primitivasCanvas, type MedidorBarra } from "./medidor";
export { colocarBarra, colocarPanel, conservarOrigen, ALTO_BARRA } from "./colocacion";

const barras = new WeakMap<Lienzo, BarraContextual>();
export const barraDe = (l: Lienzo): BarraContextual | undefined => barras.get(l);

export function activarBarraContextual(lienzo: Lienzo): () => void {
  const barra = new BarraContextual(lienzo);
  barras.set(lienzo, barra);
  Object.assign(window, { __sfmapBarra: barra });
  return () => { barra.destruir(); barras.delete(lienzo); };
}
