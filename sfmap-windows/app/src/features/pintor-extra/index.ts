import { registrarPintor, type Lienzo } from "../lienzo";
import { precargarFuentes } from "../pintor-texto";
import { pintarCodigo, pintarEmbed } from "./pintor";

export { lineasCodigo, etiquetaLenguaje, rutaHtmlLocal } from "./datos";
export { renglon, montserrat, type EstiloRenglon, type Alinea } from "./pintor";
export { caminoRedondeado } from "./camino";

export function activarPintorExtra(_lienzo: Lienzo): () => void {
  void precargarFuentes();
  const quitar = [registrarPintor("code", { pintar: pintarCodigo }), registrarPintor("embed", { pintar: pintarEmbed })];
  return () => quitar.forEach((f) => f());
}
