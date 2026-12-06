import type { Gesto } from "..";
import { esHerramientaMano } from "./pasos";

export const PRIORIDAD_PANEO = 8000;

export function gestoCamara(): Gesto {
  return {
    id: "camara",
    prioridad: PRIORIDAD_PANEO,
    pulsar(ev, l) {
      const panea = ev.boton === 1 || (ev.boton === 0 && (l.teclaPulsada("Space") || esHerramientaMano(l.herramienta)));
      if (!panea) return null;
      let ultimo = ev.pantalla;
      return {
        cursor: "grabbing",
        mover(m, lz) {
          lz.camara.moverPantalla(m.pantalla.x - ultimo.x, m.pantalla.y - ultimo.y);
          ultimo = m.pantalla;
        },
      };
    },
    rueda(ev, l) {
      if (ev.clase === "panear") l.camara.moverPantalla(-ev.dx, -ev.dy);
      else l.camara.zoomEn(ev.pantalla, ev.factor);
      return true;
    },
  };
}
