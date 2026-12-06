import { registrarPintorWidget } from "../widgets-dia";
import { pintarCuerpoMonk } from "./pintor";

export { pintarCuerpoMonk, type EntradaMonk } from "./pintor";

export function activarWidgetMonk(): () => void {
  return registrarPintorWidget("monk", pintarCuerpoMonk);
}
