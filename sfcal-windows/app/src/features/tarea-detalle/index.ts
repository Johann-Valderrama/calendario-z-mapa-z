import type { App } from "../app";
import { todoistDe } from "../todoist";
import { avisarSinTodoist, montarControlador } from "./controlador";
import "./tarea-detalle.css";

export { avisarSinTodoist };

export function activarTareaDetalle(app: App): () => void {
  return app.alMontar((a) => {
    const td = todoistDe(a);
    if (td) return montarControlador(a, td);
    return a.atajos.registrar({ id: "tarea:nueva", combo: "r", accion: () => avisarSinTodoist(a) });
  });
}
