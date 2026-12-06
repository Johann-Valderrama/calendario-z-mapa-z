import type { DateKit } from "../dia";
import type { EstadoDia, Servicio } from "../fuentes-dia";
import { pintorDe, registrarGesto, registrarPintor, type Lienzo } from "../lienzo";
import { temaDe } from "../tema";
import { crearCierreDeTareas } from "../widgets-tareas";
import { tipoWidget } from "./chips";
import { gestoCasilla, gestoControles } from "./gesto";
import { pintarWidget } from "./pintor";

export {
  diasDeVista, elegirVistaCalendario, esVistaCalendario, forzarVistaCalendario, rotuloVista, vistaCalendarioElegida, vistaSfcal,
  VISTAS_CALENDARIO, type VistaCalendario,
} from "./vista";
export { chipsDeVista, margenChip, tipoWidget, vistaEn } from "./chips";
export { pintarCuerpoCalendario, tareasCalendario, type EntradaCalendario } from "./calendario";
export { pintarWidget, registrarPintorWidget, type EntradaDia, type PintorWidget } from "./pintor";
export { gestoCasilla, gestoControles, PRIORIDAD_CASILLA, PRIORIDAD_CONTROLES } from "./gesto";

export interface DependenciasWidgets {
  estado: () => EstadoDia;
  kit: DateKit;
  ahora?: () => Date;
  servicio: Servicio;
  refrescar: () => Promise<void>;
}

const decir = (texto: string, error: boolean) =>
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "widgets-dia" } }));

function objetivoMin(): number {
  if (typeof document === "undefined") return 0;
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--objetivo-min"));
  return Number.isFinite(v) ? v : 0;
}

export function activarWidgetsDia(lienzo: Lienzo, dep: DependenciasWidgets): () => void {
  const ahora = dep.ahora ?? (() => new Date());
  const base = pintorDe("shape");
  const cierre = crearCierreDeTareas({ servicio: dep.servicio, redibujar: () => lienzo.redibujar(), avisar: decir, refrescar: dep.refrescar });
  const quitar = [
    base ? registrarPintor("shape", {
      ...base,
      pintar(ctx, e, info) {
        base.pintar(ctx, e, info);
        if (tipoWidget(e) !== null) pintarWidget(ctx, e, temaDe(info.tema), { dia: dep.estado(), kit: dep.kit, ahora: ahora() });
      },
    }) : () => undefined,
    registrarGesto(gestoControles(objetivoMin)),
    registrarGesto(gestoCasilla(cierre, objetivoMin)),
  ];
  return () => { for (const q of quitar) q(); };
}
