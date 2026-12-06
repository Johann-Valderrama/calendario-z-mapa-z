import type { Captura, EventoPuntero, Gesto, Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { controlEn, pulsarControl } from "../vistas-tareas";
import { estaCerrada, margenCasilla, tareaEn, type CierreDeTareas } from "../widgets-tareas";
import { margenChip, tipoWidget, vistaEn } from "./chips";
import { elegirVistaCalendario } from "./vista";

export const PRIORIDAD_CONTROLES = 5510;
export const PRIORIDAD_CASILLA = 5490;
const VACIA: Captura = {};

const contiene = (e: Elemento, p: { x: number; y: number }) =>
  p.x >= el.x(e) && p.x < el.x(e) + el.ancho(e) && p.y >= el.y(e) && p.y < el.y(e) + el.alto(e);

function widgetsBajo(l: Lienzo, p: { x: number; y: number }): Elemento[] {
  return [...l.elementos].reverse().filter((e) => tipoWidget(e) !== null && contiene(e, p));
}

const aplica = (ev: EventoPuntero, l: Lienzo) => ev.boton === 0 && !ev.mods.shift && l.herramienta === "seleccionar";

export function gestoControles(objetivoMin: () => number): Gesto {
  return {
    id: "widgets-dia:controles",
    prioridad: PRIORIDAD_CONTROLES,
    pulsar(ev, l) {
      if (!aplica(ev, l)) return null;
      const bajo = widgetsBajo(l, ev.mundo);
      const arriba = bajo[0];
      const v = arriba ? vistaEn(arriba, ev.mundo, margenChip(objetivoMin(), l.camara.zoom)) : null;
      if (v) {
        elegirVistaCalendario(v);
        l.redibujar();
        return VACIA;
      }
      const tareas = bajo.find((e) => tipoWidget(e) === "tareas");
      const c = tareas ? controlEn(el.id(tareas), ev.mundo) : null;
      if (!c) return null;
      pulsarControl(c.id);
      l.redibujar();
      return VACIA;
    },
  };
}

export function gestoCasilla(cierre: CierreDeTareas, objetivoMin: () => number): Gesto {
  return {
    id: "widgets-dia:casilla",
    prioridad: PRIORIDAD_CASILLA,
    pulsar(ev, l) {
      if (!aplica(ev, l)) return null;
      const margen = margenCasilla(objetivoMin(), l.camara.zoom);
      for (const w of widgetsBajo(l, ev.mundo)) {
        const id = tareaEn(el.id(w), ev.mundo, margen);
        if (id === null || estaCerrada(id)) continue;
        void cierre.pulsarEn(el.id(w), ev.mundo, margen);
        return VACIA;
      }
      return null;
    },
  };
}
