import type { App } from "../app";
import { Paneo } from "./paneo";

const DELTA_RUEDA = 50;

export interface OpcionesRueda {
  ventanaActiva?: () => boolean;
}

export function esPreciso(ev: { deltaMode: number; deltaX: number; deltaY: number }): boolean {
  if (ev.deltaMode !== 0) return false;
  return Math.max(Math.abs(ev.deltaX), Math.abs(ev.deltaY)) < DELTA_RUEDA;
}

export function instalarRueda(app: App, destino: Window, o: OpcionesRueda = {}): () => void {
  const paneo = new Paneo();
  const activa = o.ventanaActiva ?? (() => document.hasFocus());
  const fn = (ev: WheelEvent) => {
    const r = paneo.procesar(
      { dx: ev.deltaX, dy: ev.deltaY, preciso: esPreciso(ev), t: ev.timeStamp },
      { modo: app.estado.mode, activo: activa() && !app.estado.isEditingSomething },
    );
    if (r.paso?.tipo === "dia") app.estado.scrollDays(r.paso.dir);
    else if (r.paso?.tipo === "periodo") app.estado.step(r.paso.dir);
    if (r.consumir) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  };
  destino.addEventListener("wheel", fn, { passive: false, capture: true });
  return () => destino.removeEventListener("wheel", fn, { capture: true });
}
