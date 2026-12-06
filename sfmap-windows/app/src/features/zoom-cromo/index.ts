import type { Lienzo } from "../lienzo";
import { ZoomCromo } from "./zoom-cromo";

export { ZoomCromo } from "./zoom-cromo";
export { CLAVE_ESCALA, PASO_TECLADO, PIEZAS_CROMO, factorDeRueda, ordenDeTecla, sobreCromo } from "./modelo";

export function activarZoomCromo(lienzo: Lienzo): () => void {
  const zoom = new ZoomCromo(lienzo);
  Object.assign(window, { __sfmapZoomCromo: zoom });
  return () => zoom.destruir();
}
