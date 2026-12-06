import { abrirHtml, leerTextoDoc } from "../documentos";
import { irAEnlace, registrarDocumentos } from "../enlaces";
import type { Lienzo, SesionPagina } from "../lienzo";
import { PanelDocumento, type DepsPanel } from "./panel";

export { PanelDocumento, type DepsPanel, type CambioPanel } from "./panel";
export { analizar, enLinea, type Bloque, type Trozo } from "./markdown";
export { leerActivos, guardarActivos, CLAVE_ACTIVOS } from "./activos";

const paneles = new WeakMap<Lienzo, PanelDocumento>();
export const panelDocumentoDe = (l: Lienzo): PanelDocumento | undefined => paneles.get(l);

export function activarPanelDocumento(lienzo: Lienzo, sesion: SesionPagina, deps: DepsPanel = { leerTexto: leerTextoDoc, abrirHtml }): () => void {
  const panel = new PanelDocumento(lienzo, deps, (liga) => { void irAEnlace(lienzo, sesion, liga); });
  paneles.set(lienzo, panel);
  Object.assign(window, { __sfmapPanelDoc: panel });
  const quitar = registrarDocumentos(lienzo, { activos: () => panel.activos, abrir: (ruta) => { void panel.abrirDoc(ruta); } });
  return () => {
    quitar();
    panel.destruir();
    paneles.delete(lienzo);
  };
}
