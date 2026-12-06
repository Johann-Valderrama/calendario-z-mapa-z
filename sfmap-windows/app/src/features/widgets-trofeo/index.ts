import { registrarPintorWidget } from "../widgets-dia";
import { PACTO_EJEMPLO, type Pacto } from "./pacto";
import { pintarCuerpoTrofeo } from "./pintor";

export { lecturaMrr, pintarCuerpoTrofeo } from "./pintor";
export { avance, diasRestantes, finDelPacto, PACTO_EJEMPLO, type FechaPacto, type Pacto } from "./pacto";

export function activarWidgetTrofeo(pacto: Pacto = PACTO_EJEMPLO): () => void {
  return registrarPintorWidget("trofeo", (ctx, e, t, entrada) => pintarCuerpoTrofeo(ctx, e, t, entrada, pacto));
}
