import type { Gesto, Lienzo } from "../lienzo";
import { ajustarGrosor } from "../tinta-entrada";
import { ultimoPunteroFueLapiz } from "./procedencia";
import { PRIORIDAD_DIAL, decidir } from "./reglas";

export interface DependenciasDial {
  esDial: () => boolean;
  ajustar: (l: Lienzo, paso: number) => void;
}

export function gestoDial(d: DependenciasDial = { esDial: ultimoPunteroFueLapiz, ajustar: ajustarGrosor }): Gesto {
  return {
    id: "dial-tableta",
    prioridad: PRIORIDAD_DIAL,
    rueda(ev, l) {
      const r = decidir(ev, d.esDial());
      if (r.tipo === "grosor") d.ajustar(l, r.paso);
      else if (r.tipo === "zoom") l.camara.zoomEn(ev.pantalla, r.factor);
      return r.tipo !== "ninguna";
    },
  };
}
