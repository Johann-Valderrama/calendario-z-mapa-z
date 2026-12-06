import { infoModo, type App } from "../app";
import "./panel.css";
import { montarPanel } from "./panel";

export { cubosDeTareas, etiquetaFecha, nombreProyecto } from "./cubos";
export type { Cubo, IdCubo } from "./cubos";

export function activarPanelTareas(app: App): () => void {
  return app.vistas.registrar({ ...infoModo("tasks"), montar: (contenedor, a) => montarPanel(contenedor, a) });
}
