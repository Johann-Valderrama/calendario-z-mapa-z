import { registrarPintor } from "../lienzo";
import { pintorConector } from "./pintor";

export { controles, redondeada, punto, muestras, cajaCamino, cajaEtiqueta } from "./trazo";

export function activarPintorConector(): () => void {
  return registrarPintor("connector", pintorConector);
}
