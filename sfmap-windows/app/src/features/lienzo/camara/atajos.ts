import type { Atajo } from "..";
import type { CursorMano } from "./cursor";
import { factorTeclado, puntoDeZoomTeclado } from "./pasos";


const COMBOS_ESPACIO = ["", "Shift+", "Ctrl+", "Alt+", "Ctrl+Shift+", "Ctrl+Alt+", "Shift+Alt+", "Ctrl+Shift+Alt+"].map((m) => `${m}Space`);

export function atajosCamara(cursor: CursorMano): Atajo[] {
  const zoomTeclado = (dir: 1 | -1): Atajo["accion"] => (_ev, l) => {
    const p = puntoDeZoomTeclado(l.puntero?.pantalla ?? null, l.camara.ancho, l.camara.alto);
    l.camara.zoomEn(p, factorTeclado(dir));
  };
  return [
    {
      id: "camara-espacio", combo: COMBOS_ESPACIO, prioridad: 800,
      accion: (_ev, l) => { cursor.sincronizar(l, true); },
      alSoltar: (_ev, l) => { cursor.sincronizar(l, false); },
    },
    { id: "camara-cien", combo: "Ctrl+0", prioridad: 700, accion: (_ev, l) => { l.camara.zoomA(1); } },
    { id: "camara-acercar", combo: ["Ctrl+=", "Ctrl++"], prioridad: 500, accion: zoomTeclado(1) },
    { id: "camara-alejar", combo: ["Ctrl+-", "Ctrl+_"], prioridad: 500, accion: zoomTeclado(-1) },
    { id: "camara-encuadrar", combo: "Shift+1", prioridad: 300, accion: (_ev, l) => { l.encuadrar(); } },
  ];
}
