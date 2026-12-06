import type { TareasDelDia } from "../app";
import type { DateKit } from "../fechas";
import type { CalEvent, TodoTask } from "../modelo";

export const MAX_PILDORAS = 3;

export interface ContenidoCelda {
  eventos: CalEvent[];
  tareas: TodoTask[];
  desborde: number;
}

export function contenidoDeCelda(eventosDelDia: CalEvent[], tareasDelDia: TareasDelDia, dia: Date, fechas: DateKit): ContenidoCelda {
  const todoElDia = eventosDelDia.filter((e) => e.isAllDay);
  const conHora = eventosDelDia.filter((e) => !e.isAllDay && fechas.isSameDay(e.start, dia));
  const eventos = [...todoElDia, ...conHora].slice(0, MAX_PILDORAS);
  const lista = [...tareasDelDia.sinHora, ...tareasDelDia.conHora];
  const espacio = Math.max(0, MAX_PILDORAS - eventos.length);
  const desborde = todoElDia.length + conHora.length - eventos.length + Math.max(0, lista.length - espacio);
  return { eventos, tareas: lista.slice(0, espacio), desborde };
}
