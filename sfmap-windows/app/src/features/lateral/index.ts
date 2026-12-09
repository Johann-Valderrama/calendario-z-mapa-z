import type { Lienzo, SesionPagina } from "../lienzo";
import { Lateral } from "./lateral";

export { Lateral, type Extension, type InfoFila, type ItemMenuExt } from "./lateral";
export { ALTO_BANDA } from "./estilos";
export { confirmar, elegir, abrirMenu, mostrarAviso, type ItemMenu, type BotonDialogo, type OpcionElegir } from "./dialogos";
export {
  planDe, raizDe, paginasDe, carpetasDe, espacios, lienzosDe, lienzoVecino, rutaDe, nombreLargoDe, firmaListas, porNombre, recortarMedio,
  puedeTenerSubcarpetas, destinosDeCarpeta, type Fila, type EntradaPlan, type DestinoFila,
} from "./modelo";
export { leerUltima, leerUltimaDe, leerAncho, clampAncho, ANCHO_MIN, ANCHO_MAX, ANCHO_POR_DEFECTO } from "./preferencias";

const paneles = new WeakMap<Lienzo, Lateral>();
export const lateralDe = (l: Lienzo): Lateral | undefined => paneles.get(l);

export function activarLateral(lienzo: Lienzo, sesion: SesionPagina): () => void {
  const lateral = new Lateral(lienzo, sesion);
  paneles.set(lienzo, lateral);
  Object.assign(window, { __sfmapLateral: lateral });
  queueMicrotask(() => {
    const listo = (window as unknown as { __sfmap?: { listo?: Promise<unknown> } }).__sfmap?.listo;
    void Promise.resolve(listo).then(() => { lateral.seguirEspacio = true; }, () => { lateral.seguirEspacio = true; });
  });
  return () => { lateral.destruir(); paneles.delete(lienzo); };
}
