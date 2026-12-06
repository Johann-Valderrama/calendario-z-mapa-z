import type { Lienzo } from "..";
import { esHerramientaMano } from "./pasos";

export function crearCursorMano() {
  let puesto = false;
  return {
    sincronizar(l: Lienzo, espacioAbajo: boolean): void {
      if (espacioAbajo || esHerramientaMano(l.herramienta)) { l.ponerCursor("grab"); puesto = true; }
      else if (puesto) { l.ponerCursor(null); puesto = false; }
    },
  };
}
export type CursorMano = ReturnType<typeof crearCursorMano>;
