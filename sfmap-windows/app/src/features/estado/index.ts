import { registrarAtajo, type Lienzo, type SesionPagina } from "../lienzo";
import * as biblioteca from "../biblioteca";
import { BarraEstado } from "./barra";

export { BarraEstado } from "./barra";
export {
  NIVELES_ZOOM, textoZoom, zoomNominal, nivelActual, selloDe, resumenSello, detalleSello, textoMensaje, type Sello,
} from "./reglas";

const controladores = new WeakMap<Lienzo, BarraEstado>();
export const estadoDe = (l: Lienzo): BarraEstado | undefined => controladores.get(l);

export function activarEstado(lienzo: Lienzo, _sesion: SesionPagina): () => void {
  const soloLectura = biblioteca.rutas().then((r) => r.soloLectura, () => false);
  const barra = new BarraEstado(lienzo, soloLectura);
  controladores.set(lienzo, barra);
  Object.assign(window, { __sfmapEstado: barra });
  const quitarAtajo = registrarAtajo({
    id: "estado:cerrar-menu", combo: "Escape", prioridad: 940, repetir: false, cuando: () => barra.menuAbierto !== null,
    accion: () => { barra.cerrarMenu(); },
  });
  return () => { quitarAtajo(); barra.destruir(); controladores.delete(lienzo); };
}
