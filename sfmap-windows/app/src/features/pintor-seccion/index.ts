import { registrarPintor } from "../lienzo";
import { pintarSeccion } from "./pintor";

export function activarPintorSeccion(): () => void {
  return registrarPintor("frame", { capa: "seccion", pintar: pintarSeccion });
}
