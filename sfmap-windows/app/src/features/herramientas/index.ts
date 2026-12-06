import { registrarHerramienta, type Lienzo } from "../lienzo";
import { herramientasDeCrear } from "./crear";
import { Rail } from "./rail";
import { activarTintaEnVivo } from "./tinta-captura";

export { HERRAMIENTAS, GRUPOS, defDe, cajaDeCreacion, normalizar, textoGlobo, type DefHerramienta, type ClaseHerramienta } from "./catalogo";
export { crearArrastrando } from "./crear";
export {
  capturaTinta, puntoDeMuestra, entraMuestra, terminarTrazo, borradorDe, type OpcionesCapturaTinta,
} from "./tinta-captura";
export {
  ajustesTinta, ponerTinta, alCambiarTinta, grosorTintaAjustado, GROSORES_TINTA, TINTAS, AMBITO_TINTA, type AjustesTinta,
} from "./ajustes";
export { cursorDe, cursorColocacion, CURSOR_LAPIZ, CURSOR_MARCADOR } from "./cursores";
export { Rail } from "./rail";

export const SUPERPOSICION_TINTA_EN_VIVO = "herramientas:tinta-en-vivo";

const rieles = new WeakMap<Lienzo, Rail>();
export const railDe = (l: Lienzo): Rail | undefined => rieles.get(l);

export function activarHerramientas(lienzo: Lienzo): () => void {
  const rail = new Rail(lienzo);
  rieles.set(lienzo, rail);
  Object.assign(window, { __sfmapRail: rail });
  const quitar = [...herramientasDeCrear().map(registrarHerramienta), activarTintaEnVivo()];
  return () => { for (const q of quitar) q(); rail.destruir(); rieles.delete(lienzo); };
}
