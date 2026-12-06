import { infoModo, type App } from "../app";
import "./anio.css";
import { montarAnio } from "./vista";

export { diasConEventos, filasDelMes, LETRAS_DIAS } from "./anio";

export function activarVistaAnio(app: App): () => void {
  return app.vistas.registrar({ ...infoModo("year"), montar: (contenedor, a) => montarAnio(contenedor, a) });
}
