import { registrarAtajo, type Lienzo } from "../lienzo";
import { atajosEdicion } from "./atajos";
import { activarMenu } from "./menu";
import { crearModoRecorte, registrarModoRecorte } from "./modo-recorte";
import { pegarDeEvento } from "./portapapeles";

export { borrar, agrupar, desagrupar, ordenarZ, pegarElementos } from "./operaciones";
export { reordenar, juntar, type Movimiento } from "./orden";
export { recorteDe, tieneRecorte, aplicar as aplicarRecorte, SesionRecorte } from "./recorte";
export {
  borrarSeleccion, copiar, cortar, pegar, paqueteDeCopia, elementosDeTexto, puntoDePegado,
} from "./portapapeles";
export {
  duplicarSeleccion, seleccionarTodo, agruparSeleccion, desagruparSeleccion, alternarCandadoSeleccion, ordenarSeleccion,
  alinearSeleccion, distribuirSeleccion,
} from "./acciones";
export { medidorCanvas } from "./medidor";
export { ponerAqui } from "./menu";

export function activarEdicion(lienzo: Lienzo): () => void {
  const modo = crearModoRecorte(lienzo);
  const quitarRecorte = registrarModoRecorte(lienzo, modo);
  const { menu, quitar: quitarMenu } = activarMenu(lienzo, modo);
  const quitarAtajos = atajosEdicion(lienzo, modo, menu).map((a) => registrarAtajo(a));
  const alPegar = (ev: ClipboardEvent) => { void pegarDeEvento(lienzo, ev); };
  document.addEventListener("paste", alPegar);
  return () => { quitarRecorte(); quitarMenu(); quitarAtajos.forEach((q) => q()); document.removeEventListener("paste", alPegar); modo.cancelar(); };
}
