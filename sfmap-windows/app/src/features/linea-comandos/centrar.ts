import { textoEditable } from "../editor-texto";
import type { Lienzo } from "../lienzo";

const MAX_ROTULO = 40;
const ZOOM_MIN_AL_CENTRAR = 0.5;

function decir(texto: string, error: boolean): void {
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "linea-comandos" } }));
}

export function centrarSeleccionar(lienzo: Lienzo, id: string): boolean {
  const e = lienzo.porId(id);
  if (!e) {
    decir(`⚠︎ no encontré el elemento ${id}`, true);
    return false;
  }
  const caja = lienzo.cajaVisual(e);
  lienzo.seleccion.poner([id]);
  lienzo.camara.poner({ x: caja.x + caja.width / 2, y: caja.y + caja.height / 2, zoom: Math.max(ZOOM_MIN_AL_CENTRAR, lienzo.camara.zoom) });
  const rotulo = textoEditable(e);
  decir(`Levy señala: ${rotulo === "" ? id : [...rotulo].slice(0, MAX_ROTULO).join("")}`, false);
  return true;
}
