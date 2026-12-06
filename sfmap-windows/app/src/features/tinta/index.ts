import { registrarPintor } from "../lienzo";
import { pintarTinta } from "./pintor";

export { caminoTinta, trazarCamino, diametro, type PuntoTinta, type OpcionesTinta, type ElementoCamino } from "./motor";
export { puntosDe, opcionesDe } from "./pintor";

export function activarTinta(): () => void {
  return registrarPintor("ink", { pintar: pintarTinta });
}
