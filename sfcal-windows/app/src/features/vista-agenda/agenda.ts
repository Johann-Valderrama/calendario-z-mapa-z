import type { OperacionesFecha } from "../app";
import type { CalEvent, TodoTask } from "../modelo";

export const HORIZONTE = 45;

export interface SeccionDia {
  dia: Date;
  todoElDia: CalEvent[];
  tareas: TodoTask[];
  conHora: CalEvent[];
}

export function seccionesDeAgenda(
  f: Pick<OperacionesFecha, "startOfDay" | "addDays">,
  foco: Date,
  eventos: (dia: Date) => CalEvent[],
  tareas: (dia: Date) => { conHora: TodoTask[]; sinHora: TodoTask[] },
  horizonte = HORIZONTE,
): SeccionDia[] {
  const inicio = f.startOfDay(foco);
  const out: SeccionDia[] = [];
  for (let i = 0; i < horizonte; i++) {
    const dia = f.addDays(inicio, i);
    const evs = eventos(dia);
    const t = tareas(dia);
    const ts = [...t.sinHora, ...t.conHora];
    if (evs.length === 0 && ts.length === 0) continue;
    out.push({ dia, todoElDia: evs.filter((e) => e.isAllDay), tareas: ts, conHora: evs.filter((e) => !e.isAllDay) });
  }
  return out;
}
