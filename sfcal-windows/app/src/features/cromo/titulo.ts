import { cap, type DateKit } from "../fechas";
import type { ModoVista } from "../app";

export function tituloDelModo(modo: ModoVista, foco: Date, fechas: DateKit): string {
  switch (modo) {
    case "year":
      return String(fechas.componentes(foco).year);
    case "month":
    case "agenda":
      return cap(fechas.monthYear(foco));
    case "week":
      return cap(fechas.monthYear(fechas.weekDays(foco)[3]));
    case "fourDay":
      return cap(fechas.monthYear(foco));
    case "day":
      return cap(fechas.fullDay(foco));
    case "tasks":
      return "Tareas";
    case "kanban":
      return "Flujo";
  }
}

export interface PartesTitulo {
  principal: string;
  anio: string | null;
}

export function partesDelTitulo(modo: ModoVista, titulo: string): PartesTitulo {
  const palabras = titulo.split(" ").filter((p) => p !== "");
  const ultima = palabras[palabras.length - 1];
  if (modo !== "day" && palabras.length >= 2 && /^[+-]?\d+$/.test(ultima)) {
    return { principal: palabras.slice(0, -1).join(" "), anio: ultima };
  }
  return { principal: titulo, anio: null };
}
