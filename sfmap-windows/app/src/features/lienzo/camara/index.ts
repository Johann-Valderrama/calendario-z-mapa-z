import { registrarAtajo, registrarGesto, type Lienzo } from "..";
import { atajosCamara } from "./atajos";
import { crearCursorMano } from "./cursor";
import { gestoCamara } from "./paneo";

export { PASO_ZOOM_TECLADO, ESCALA_PELLIZCO, HERRAMIENTAS_MANO, esHerramientaMano } from "./pasos";
export { PRIORIDAD_PANEO } from "./paneo";

export function activarCamara(lienzo: Lienzo): () => void {
  const cursor = crearCursorMano();
  const sincronizar = () => cursor.sincronizar(lienzo, lienzo.teclaPulsada("Space"));
  sincronizar();
  const quitar = [registrarGesto(gestoCamara()), ...atajosCamara(cursor).map(registrarAtajo), lienzo.on("herramienta", sincronizar)];
  return () => { for (const q of quitar) q(); };
}
