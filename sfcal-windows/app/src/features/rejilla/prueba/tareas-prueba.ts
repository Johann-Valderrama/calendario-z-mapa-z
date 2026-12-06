import type { FuenteTareas } from "../../app";
import type { DateKit } from "../../fechas";
import type { TodoTask } from "../../modelo";

const tarea = (id: string, content: string, due: Date | undefined, hasTime: boolean, durationMin?: number): TodoTask => ({
  id, content, description: "", labels: [], due, hasTime, priority: 1, durationMin, pendingDone: false,
});

export function tareasDelFixture(f: DateKit): TodoTask[] {
  return [
    tarea("t01", "Escribir el informe", f.fecha(2026, 12, 9, 9, 0), true, 90),
    tarea("t02", "Llamar al contador", f.fecha(2026, 12, 9, 11, 0), true, 30),
    tarea("t03", "Comprar regalo de Ana", f.fecha(2026, 12, 9), false),
    tarea("t04", "Pagar factura de luz", f.fecha(2026, 12, 7), false),
    tarea("t05", "Preparar demo", new Date("2026-12-10T15:00:00Z"), true),
    tarea("t07", "Mudanza de oficina", f.fecha(2026, 12, 12), false),
    tarea("t11", "Comprar regalos de Navidad", f.fecha(2026, 12, 20), false),
    tarea("t12", "Renovar pasaporte", f.fecha(2027, 1, 5), false),
    tarea("t13", "Enviar reporte semanal", f.fecha(2026, 12, 11, 17, 0), true, 45),
    tarea("t14", "Regar las plantas", f.fecha(2026, 12, 8, 7, 30), true),
    tarea("t15", "Llamar a mamá", f.fecha(2026, 12, 13, 12, 0), true),
  ];
}

export function fuenteTareasDePrueba(f: DateKit): FuenteTareas {
  const todas = tareasDelFixture(f);
  return {
    tasksOn(dia) {
      const del = todas.filter((t) => t.due && f.isSameDay(t.due, dia));
      return { conHora: del.filter((t) => t.hasTime), sinHora: del.filter((t) => !t.hasTime) };
    },
    pintarBloque(el, t) {
      el.textContent = t.content;
      el.style.outline = "1px dashed var(--sf-accent)";
      el.style.fontSize = "10.5px";
      el.style.overflow = "hidden";
    },
    pintarPastilla(el, t) {
      el.textContent = t.content;
      el.style.outline = "1px dashed var(--sf-accent)";
      el.style.padding = "3px 6px";
      el.style.fontSize = "10.5px";
      el.style.lineHeight = "1.2";
    },
    suscribir: () => () => {},
    error: null,
  };
}
