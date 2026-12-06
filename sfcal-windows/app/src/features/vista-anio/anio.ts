import type { DateKit } from "../fechas";
import { isObjetivo, type CalEvent, type CalendarInfo } from "../modelo";

export const LETRAS_DIAS = ["L", "M", "X", "J", "V", "S", "D"] as const;

export function claveDia(fechas: DateKit, d: Date): string {
  const c = fechas.componentes(d);
  return `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
}

export function filasDelMes(fechas: DateKit, ancla: Date): (Date | null)[][] {
  const mes = fechas.componentes(ancla).month;
  const dias = fechas.monthGrid(ancla);
  const filas: (Date | null)[][] = [];
  for (let f = 0; f < 6; f++) {
    const fila = dias.slice(f * 7, f * 7 + 7);
    if (fila.some((d) => fechas.componentes(d).month === mes)) {
      filas.push(fila.map((d) => (fechas.componentes(d).month === mes ? d : null)));
    }
  }
  return filas;
}

export function diasConEventos(
  fechas: DateKit,
  visibles: readonly CalendarInfo[],
  eventos: Readonly<Record<string, readonly CalEvent[]>>,
): Set<string> {
  const out = new Set<string>();
  for (const cal of visibles) {
    if (isObjetivo(cal)) continue;
    for (const e of eventos[cal.id] ?? []) out.add(claveDia(fechas, e.start));
  }
  return out;
}
