import type { TodoNewTask } from "../modelo";
import { ErrorApi, fechaInvalida, invalido } from "./errores";
import {
  escrituras, eventoCorto, exigirCalendarioPruebas, exigirEscribible, exigirGoogle, exigirTareaPruebas, exigirTodoist,
  falloTarea, idGoogleDe, incierto, listarDia, rechazo, resolverCalendario, resolverProyecto, tareaCorta, uuidDe, zona,
  type Args, type Entorno, type Salida,
} from "./comun";
import { dia, diaTexto, instante, rfc } from "./fechas-api";

export interface Intervalo {
  start: Date;
  end: Date;
  isAllDay: boolean;
}

export function intervalo(e: Entorno, args: Args): Intervalo {
  const kit = e.app.fechas;
  if (args.todo_el_dia === true) {
    if (args.inicio !== undefined || args.fin !== undefined) throw invalido("inicio", args.inicio ?? args.fin, "ausente con todo_el_dia: true (usa fecha y fecha_fin)");
    if (args.fecha === undefined) throw invalido("fecha", null, "obligatoria con todo_el_dia: true (AAAA-MM-DD)");
    const start = dia(args.fecha as string, "fecha", kit);
    const ultimo = args.fecha_fin === undefined ? start : dia(args.fecha_fin as string, "fecha_fin", kit);
    if (ultimo < start) throw fechaInvalida("fecha_fin", "un día igual o posterior a fecha");
    return { start, end: kit.addDays(ultimo, 1), isAllDay: true };
  }
  if (args.fecha !== undefined || args.fecha_fin !== undefined) throw invalido("fecha", args.fecha ?? args.fecha_fin, "ausente sin todo_el_dia: true (usa inicio y fin)");
  if (args.inicio === undefined) throw invalido("inicio", null, "obligatorio salvo todo_el_dia: true");
  if (args.fin === undefined) throw invalido("fin", null, "obligatorio salvo todo_el_dia: true");
  const z = args.zona as string | undefined;
  const start = instante(args.inicio as string, "inicio", z);
  const end = instante(args.fin as string, "fin", z);
  if (end <= start) throw fechaInvalida("fin", "una fecha y hora posterior a inicio");
  return { start, end, isAllDay: false };
}

export async function sfcalCrearEvento(e: Entorno, args: Args): Promise<Salida> {
  const { app } = e;
  exigirGoogle(app);
  const i = intervalo(e, args);
  const cal = args.calendario !== undefined ? resolverCalendario(app, args.calendario as string) : app.tienda.defaultWritableCalendar();
  if (!cal) throw new ErrorApi("CALENDARIO_NO_EXISTE", "No hay ningún calendario con permiso de escritura.", undefined, { calendarios: [] });
  exigirEscribible(app, cal);
  exigirCalendarioPruebas(e, cal);
  const titulo = args.titulo as string;
  const notas = args.notas as string | undefined;
  const ubicacion = args.ubicacion as string | undefined;
  const id = e.ctx.semilla ? idGoogleDe(e.ctx.semilla) : undefined;
  const z = zona(app);
  const vista = (d: Date) => (i.isAllDay ? diaTexto(d, z) : rfc(d, z));
  if (args.ensayar === true) {
    return {
      ensayo: true,
      haria: {
        tipo: "evento", ...(id ? { id } : {}), titulo, inicio: vista(i.start), fin: vista(i.isAllDay ? app.fechas.addDays(i.end, -1) : i.end),
        todo_el_dia: i.isAllDay, calendario: cal.id, ...(notas ? { notas } : {}), ...(ubicacion ? { ubicacion } : {}),
      },
    };
  }
  const r = await escrituras(app).crearEvento({
    calendarId: cal.id, title: titulo, start: i.start, end: i.end, isAllDay: i.isAllDay,
    ...(notas ? { description: notas } : {}), ...(ubicacion ? { location: ubicacion } : {}), ...(id ? { id } : {}),
  });
  if (r.resultado === "omitido") throw new ErrorApi("SIN_GOOGLE", `La cuenta del calendario '${cal.summary}' no está conectada.`);
  if (r.resultado === "rechazado") throw rechazo(`No se pudo crear "${titulo}": ${r.mensaje}`, r.reintentarEnS);
  if (r.resultado === "incierto") return incierto(r.mensaje, r.idPrevisto, listarDia(app, i.start, { calendarios: [cal.id], texto: titulo }));
  const ev = r.evento ?? (id ? app.tienda.event(id) : null);
  return { resultado: "confirmado", evento: ev ? eventoCorto(app, ev) : { id: id ?? null, titulo, calendario: cal.id } };
}

export async function sfcalCrearTarea(e: Entorno, args: Args): Promise<Salida> {
  const t = exigirTodoist(e.todoist);
  const titulo = (args.titulo as string).trim();
  if (!titulo) throw invalido("titulo", args.titulo, "un texto con algo más que espacios");
  exigirTareaPruebas(e, titulo);
  if (args.fecha !== undefined && args.fecha_hora !== undefined) throw invalido("fecha_hora", args.fecha_hora, "ausente si mandas fecha (usa una de las dos)");
  if (args.duracion_min !== undefined && args.fecha_hora === undefined) throw invalido("duracion_min", args.duracion_min, "ausente sin fecha_hora");
  const due = args.fecha !== undefined ? dia(args.fecha as string, "fecha", e.app.fechas)
    : args.fecha_hora !== undefined ? instante(args.fecha_hora as string, "fecha_hora") : undefined;
  const proyecto = args.proyecto !== undefined ? resolverProyecto(t, args.proyecto as string) : undefined;
  const nt: TodoNewTask = {
    content: titulo, description: (args.descripcion as string | undefined) ?? "", priority: 5 - ((args.prioridad as number | undefined) ?? 4),
    labels: (args.etiquetas as string[] | undefined) ?? [], hasTime: args.fecha_hora !== undefined,
    ...(proyecto ? { projectId: proyecto.id } : {}), ...(due ? { due } : {}),
    ...(args.duracion_min !== undefined ? { durationMin: args.duracion_min as number } : {}),
  };
  if (args.ensayar === true) {
    const previa = { id: "(nuevo)", content: nt.content, description: nt.description, labels: nt.labels, projectId: nt.projectId, due: nt.due, hasTime: nt.hasTime, priority: nt.priority, durationMin: nt.durationMin, pendingDone: false };
    return { ensayo: true, haria: tareaCorta(e.app, previa, true) };
  }
  const uuid = uuidDe(e.ctx.semilla ?? crypto.randomUUID().replace(/-/g, ""));
  let r = await t.crearConClave(nt, uuid);
  if (r.resultado === "incierto") r = await t.crearConClave(nt, uuid);
  const reconsultar = due
    ? listarDia(e.app, due, { incluir: "tareas", texto: titulo })
    : { herramienta: "sfcal_listar", argumentos: { sin_fecha: true, incluir: "tareas", texto: titulo } };
  if (r.resultado !== "confirmado") return falloTarea(r, `Todoist rechazó crear "${titulo}"`, reconsultar, null);
  return { resultado: "confirmado", tarea: tareaCorta(e.app, r.tarea) };
}
