import { registrarPintor } from "../lienzo";
import { pintarImagen } from "./pintor";

export function activarPintorImagen(): () => void {
  return registrarPintor("image", { pintar: pintarImagen });
}
