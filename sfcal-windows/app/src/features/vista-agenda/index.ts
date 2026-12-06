import { infoModo, type App } from "../app";
import "./agenda.css";
import { montarAgenda } from "./vista";

export { HORIZONTE, seccionesDeAgenda } from "./agenda";
export type { SeccionDia } from "./agenda";

export function activarVistaAgenda(app: App): () => void {
  return app.vistas.registrar({ ...infoModo("agenda"), montar: (contenedor, a) => montarAgenda(contenedor, a) });
}
