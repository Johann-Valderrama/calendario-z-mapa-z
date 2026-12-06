import { factorRueda, type EventoRueda } from "../lienzo";

export const PRIORIDAD_DIAL = 8100;
export const DOMINANCIA_X = 1.5;
export const MINIMO_X = 0.5;

export function pasoDeEje(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) > Math.abs(dy) * DOMINANCIA_X && Math.abs(dx) > MINIMO_X) return dx < 0 ? 1 : -1;
  return 0;
}

export type Decision = { tipo: "grosor"; paso: 1 | -1 } | { tipo: "zoom"; factor: number } | { tipo: "ninguna" };

export function decidir(ev: Pick<EventoRueda, "clase" | "dx" | "dy">, esDial: boolean): Decision {
  if (!esDial || ev.clase === "pellizco") return { tipo: "ninguna" };
  const paso = pasoDeEje(ev.dx, ev.dy);
  if (paso) return { tipo: "grosor", paso };
  if (ev.clase === "zoom") return { tipo: "ninguna" };
  return { tipo: "zoom", factor: factorRueda("zoom", ev.dy) };
}
