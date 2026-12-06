import type { Captura, EventoPuntero, Gesto, Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { DOBLE_CLIC_S } from "../seleccion";
import { enMarca, ligaDe, permiteEnlace } from "./destino";

export const PRIORIDAD_ENLACES = 6000;
const VACIA: Captura = {};

export function gestoEnlaces(abrir: (l: Lienzo, liga: string) => void, permite: (liga: string | undefined) => boolean = permiteEnlace): Gesto {
  let ultimo: { id: string; t: number } | null = null;

  const marcaBajo = (l: Lienzo, ev: EventoPuntero): Elemento | undefined => {
    const els = l.elementos;
    for (let i = els.length - 1; i >= 0; i--) {
      const e = els[i];
      if (!permite(ligaDe(e)) || el.bloqueado(e) || e.openOnClick === true) continue;
      if (enMarca(e, ev.mundo, l.camara.zoom)) return e;
    }
    return undefined;
  };

  return {
    id: "enlaces:abrir",
    prioridad: PRIORIDAD_ENLACES,
    pulsar(ev, l) {
      if (ev.boton !== 0) return null;
      const bajo = l.elementoEn(ev.mundo);
      const liga = bajo ? ligaDe(bajo) : undefined;
      if (ev.mods.ctrl && bajo && liga && permite(liga)) { ultimo = null; abrir(l, liga); return VACIA; }
      const previo = ultimo;
      ultimo = bajo ? { id: el.id(bajo), t: ev.tiempo / 1000 } : null;
      if (bajo && previo && previo.id === el.id(bajo) && ev.tiempo / 1000 - previo.t < DOBLE_CLIC_S
        && l.herramienta === "seleccionar" && el.tipo(bajo) === "image" && bajo.openOnClick !== true && !el.bloqueado(bajo)
        && liga && permite(liga)) {
        ultimo = null;
        abrir(l, liga);
        return VACIA;
      }
      if (!ev.mods.shift && l.herramienta === "seleccionar") {
        const e = marcaBajo(l, ev);
        const ligaMarca = e && ligaDe(e);
        if (e && ligaMarca) { ultimo = null; abrir(l, ligaMarca); return VACIA; }
      }
      return null;
    },
    sobrevolar(ev, l) {
      if (l.herramienta !== "seleccionar") return null;
      if (marcaBajo(l, ev)) return "pointer";
      if (ev.mods.ctrl) {
        const e = l.elementoEn(ev.mundo);
        if (e && permite(ligaDe(e))) return "pointer";
      }
      return null;
    },
  };
}
