import type { Lienzo, SesionPagina } from "../lienzo";
import { Header } from "./header";

export { Header } from "./header";

export function activarHeader(lienzo: Lienzo, sesion: SesionPagina): () => void {
  const header = new Header(lienzo, sesion);
  Object.assign(window, { __sfmapHeader: header });
  return () => header.destruir();
}
