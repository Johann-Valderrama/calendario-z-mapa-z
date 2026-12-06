import { lateralDe } from "../lateral";
import type { Lienzo, SesionPagina } from "../lienzo";
import { forzarVentana } from "../sensores";
import { forzarVistaCalendario } from "../widgets-dia";
import { centrarSeleccionar } from "./centrar";
import { leerLineaComandos } from "./argumentos";

export { leerLineaComandos, type LineaComandos, type Utileria } from "./argumentos";
export { centrarSeleccionar } from "./centrar";
export { ejecutarMedir, medirDeLaApp, type PuertasMedir } from "./medir";

type Listo = () => unknown;

const listoDeLaApp: Listo = () => (window as unknown as { __sfmap?: { listo?: unknown } }).__sfmap?.listo;

export function activarLineaComandos(lienzo: Lienzo, sesion: SesionPagina, listo: Listo = listoDeLaApp): () => void {
  const args = leerLineaComandos();
  forzarVistaCalendario(args.vista);
  forzarVentana(args.ventana);
  const quitar: (() => void)[] = [];
  if (args.lateral) lateralDe(lienzo)?.ponerAbierto(true);
  const id = args.centrar;
  if (id !== null) {
    const aplicar = () => { centrarSeleccionar(lienzo, id); };
    queueMicrotask(() => {
      void Promise.resolve(listo()).then(() => {
        if (sesion.id) { aplicar(); return; }
        const dejar = lienzo.on("pagina", () => { dejar(); queueMicrotask(aplicar); });
        quitar.push(dejar);
      }, () => {});
    });
  }
  return () => { for (const q of quitar) q(); };
}
