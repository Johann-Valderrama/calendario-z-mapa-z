import type { DateKit } from "../dia";
import { servicioTauri } from "../fuentes-dia";
import { leerMrr } from "../nube";
import { crearCronista, type Cronista } from "./cronista";
import { alVolverALaVentana, programarConTemporizador } from "./reloj";

export { arrancarCronista, crearCronista, PERIODO_MRR_MS, VARA_MRR_MS, type Cronista, type DependenciasCronista, type EstadoCronista } from "./cronista";
export { leerPuntosMrr, type FuenteMrr, type PuntoMrr } from "./mrr";
export { crearFuenteDelDia, type FuenteDelDia } from "./fuente-del-dia";

export const crearCronistaDeLaApp = (kit: DateKit, alCambiar: () => void): Cronista =>
  crearCronista({
    servicio: servicioTauri,
    kit,
    ahora: () => new Date(),
    programar: programarConTemporizador,
    alVolver: alVolverALaVentana,
    alCambiar,
    mrr: leerMrr,
  });
