import type { Captura, Gesto, Lienzo } from "../lienzo";
import { el } from "../modelo";
import { DOBLE_CLIC_S } from "../seleccion";
import { rutaEmbed } from "./geometria";

export const PRIORIDAD_TOCAR = 10400;
export const PRIORIDAD_ACTIVAR = 6500;
const VACIA: Captura = {};
const DISTANCIA_DOBLE_PX = 4;

export function gestoTocar(alTocar: () => void): Gesto {
  return {
    id: "html-embebido:tocar",
    prioridad: PRIORIDAD_TOCAR,
    pulsar(ev) {
      if (ev.boton === 0) alTocar();
      return null;
    },
  };
}

export function gestoActivar(activar: (l: Lienzo, id: string) => void): Gesto {
  let previo: { t: number; x: number; y: number } | null = null;
  return {
    id: "html-embebido:activar",
    prioridad: PRIORIDAD_ACTIVAR,
    pulsar(ev, l) {
      if (ev.boton !== 0) return null;
      const t = ev.tiempo / 1000;
      const doble = previo !== null && t - previo.t < DOBLE_CLIC_S
        && Math.hypot(ev.pantalla.x - previo.x, ev.pantalla.y - previo.y) <= DISTANCIA_DOBLE_PX;
      previo = doble ? null : { t, x: ev.pantalla.x, y: ev.pantalla.y };
      if (!doble || l.herramienta !== "seleccionar") return null;
      const bajo = l.elementoEn(ev.mundo);
      if (!bajo || rutaEmbed(bajo) === undefined) return null;
      const id = el.id(bajo);
      l.seleccion.poner([id]);
      activar(l, id);
      return VACIA;
    },
  };
}
