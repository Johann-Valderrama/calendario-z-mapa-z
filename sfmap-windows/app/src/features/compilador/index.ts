import type { Lienzo, SesionPagina } from "../lienzo";
import * as biblioteca from "../biblioteca";
import { guardadoDe } from "../guardado";
import { esLocal } from "../nube";
import { temaDe } from "../tema";
import { Compilador, type PuertasCompilador } from "./compilador";
import { transporteTauri } from "./transporte";

export { Compilador, recompilarRegion, type PuertasCompilador } from "./compilador";
export {
  regionesDe, rutaRegion, cuerpoRecompilar, leerRespuesta, mensajeResultado, avisoSinToken, avisoNoResponde, ErrorCompilador,
  VARIABLE_TOKEN, VARIABLE_BASE, type Region, type Resultado, type RespuestaCruda,
} from "./contrato";
export { transporteTauri, traducirFallo, type Transporte, type FalloTransporte } from "./transporte";

const controladores = new WeakMap<Lienzo, Compilador>();
export const compiladorDe = (l: Lienzo): Compilador | undefined => controladores.get(l);

const decirEnBarra = (texto: string, error: boolean): void => {
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "compilador" } }));
};

export function activarCompilador(
  lienzo: Lienzo, sesion: SesionPagina, puertas: Pick<PuertasCompilador, "ponerBoton"> & Partial<PuertasCompilador>,
): () => void {
  const soloLectura = biblioteca.rutas().then((r) => r.soloLectura, () => false);
  const c = new Compilador({
    transporte: transporteTauri,
    esLocal: () => esLocal(),
    soloLectura: () => soloLectura,
    tema: () => temaDe(lienzo.tema).nombre,
    decir: decirEnBarra,
    reabrir: (id) => guardadoDe(lienzo)?.recargar() ?? sesion.abrir(id),
    ...puertas,
  });
  controladores.set(lienzo, c);
  const quitar = lienzo.on("pagina", () => c.alAbrir(sesion.id, lienzo.documento));
  return () => { quitar(); puertas.ponerBoton(null); controladores.delete(lienzo); };
}
