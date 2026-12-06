import type { App } from "../app";
import { borrarSeleccionado } from "./borrar";

export function activarBorrar(app: App): () => void {
  return app.atajos.registrar({ id: "borrar:retroceso", combo: "Backspace", accion: () => borrarSeleccionado(app) });
}
