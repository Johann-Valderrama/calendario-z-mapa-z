import type { Lienzo, SesionPagina } from "../lienzo";
import { Minimapa } from "./minimapa";

export { Minimapa } from "./minimapa";
export { mundoDe, transformar, aVista, aMundo, visibleDe, minimapaVisible, ANCHO, ALTO, PAD, MIN_FORMA, ANCHO_MIN_CON_PANEL } from "./geometria";

const controladores = new WeakMap<Lienzo, Minimapa>();
export const minimapaDe = (l: Lienzo): Minimapa | undefined => controladores.get(l);

export function activarMinimapa(lienzo: Lienzo, _sesion: SesionPagina): () => void {
  const mapa = new Minimapa(lienzo);
  controladores.set(lienzo, mapa);
  Object.assign(window, { __sfmapMinimapa: mapa });
  return () => { mapa.destruir(); controladores.delete(lienzo); };
}
