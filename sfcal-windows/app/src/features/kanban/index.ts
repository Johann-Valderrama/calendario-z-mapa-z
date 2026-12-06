import { infoModo, type App } from "../app";
import "./kanban.css";
import { montarKanban } from "./vista";

export { accionDeSoltar, chipDeFecha, columnasDelTablero, insigniaDeProyecto, nombreDeProyecto } from "./columnas";
export type { AccionSoltar, ChipFecha, Columna } from "./columnas";

export function activarKanban(app: App): () => void {
  return app.vistas.registrar({ ...infoModo("kanban"), montar: (contenedor, a) => montarKanban(contenedor, a) });
}
