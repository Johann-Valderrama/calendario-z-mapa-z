import { registrarPintor } from "../lienzo";
import { pintarTabla } from "./pintor";

export { geometriaTabla, celdasDe, baseDeFila, type GeometriaTabla, type Celda } from "./tabla";

export function activarPintorTabla(): () => void {
  return registrarPintor("table", { pintar: pintarTabla });
}
