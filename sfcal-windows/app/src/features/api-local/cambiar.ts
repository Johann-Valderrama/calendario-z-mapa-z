import { ErrorApi, fechaInvalida, invalido } from "./errores";
import {
  buscarTarea, escrituras, eventoCorto, exigirCalendarioPruebas, exigirEscribible, exigirIdDefinitivo,
  exigirTareaPruebas, exigirTodoist, falloTarea, incierto, listarDia, rechazo, resolverCalendario, tareaCorta, uuidDe, zona,
  type Args, type Entorno, type Salida,
} from "./comun";
import { dia, diaTexto, instante, rfc } from "./fechas-api";

const CAMPOS_EVENTO = ["titulo", "inicio", "fin", "zona", "todo_el_dia", "fecha", "fecha_fin", "notas", "ubicacion", "calendario"];

export async function sfcalCambiar(e: Entorno, args: Args): Promise<Salida> {
  const id = args.id as string;
  exigirIdDefinitivo(id);
  const s = await (args.tipo === "tarea" ? cambiarTarea(e, id, args) : cambiarEvento(e, id, args));
  return { ...s, contenido_no_confiable: true };
}

async function cambiarTarea(e: Entorno, id: string, args: Args): Promise<Salida> {
  const sobra = [...CAMPOS_EVENTO, "si_version"].find((k) => args[k] !== undefined);
  if (sobra) throw invalido(sobra, args[sobra], "ausente para una tarea (una tarea solo acepta completada)");
  if (args.completada === undefined) throw invalido("completada", null, "obligatorio para una tarea: true completa, false reabre");
  const t = exigirTodoist(e.todoist);
  const { tarea, completada } = await buscarTarea(t, id);
  exigirTareaPruebas(e, tarea.content);
  const quiere = args.completada as boolean;
  const antes = { completada };
  if (quiere === completada) return { resultado: "confirmado", sin_cambios: true, tarea: tareaCorta(e.app, tarea, false, completada), antes };
  if (args.ensayar === true) return { ensayo: true, haria: { ...tareaCorta(e.app, tarea), completada: quiere }, antes };
  const uuid = uuidDe(e.ctx.semilla ?? crypto.randomUUID().replace(/-/g, ""));
  const r = quiere ? await t.completarConClave(tarea, uuid) : await t.reabrirConClave(tarea, uuid);
  const aviso = `Todoist rechazó ${quiere ? "completar" : "reabrir"} "${tarea.content}"`;
  const reconsultar = { herramienta: "sfcal_cambiar", argumentos: { ...args, ensayar: true } };
  if (r.resultado !== "confirmado") return falloTarea(r, aviso, reconsultar, id);
  return { resultado: "confirmado", tarea: { ...tareaCorta(e.app, tarea), completada: quiere }, antes };
}

async function cambiarEvento(e: Entorno, id: string, args: Args): Promise<Salida> {
  const { app } = e;
  if (args.completada !== undefined) throw invalido("completada", args.completada, "ausente para un evento (solo aplica a tareas)");
  if (!CAMPOS_EVENTO.some((k) => k !== "zona" && args[k] !== undefined)) {
    throw invalido("titulo", null, `al menos uno de ${CAMPOS_EVENTO.filter((k) => k !== "zona").join(", ")}`);
  }
  const ev = app.tienda.event(id);
  if (!ev || ev.status === "cancelled") throw new ErrorApi("NO_ENCONTRADO", `No hay ningún evento con id ${id}.`);
  if (ev.pending) throw new ErrorApi("ID_PENDIENTE", "El evento tiene una escritura en curso que Google todavía no confirmó.");
  if (args.si_version !== undefined && args.si_version !== (ev.etag ?? "")) {
    throw new ErrorApi("CAMBIO_DESDE_LA_VISTA", "El evento cambió desde que lo leíste.",
      "Vuelve a leer el evento con sfcal_listar y detalle: completo, revisa qué cambió y decide si tu cambio sigue teniendo sentido antes de repetirlo con la version nueva.",
      { version_actual: ev.etag ?? null });
  }
  const cal = app.tienda.calendar(ev.calendarId);
  if (!cal) throw new ErrorApi("NO_ENCONTRADO", `El calendario del evento ${id} ya no está.`);
  exigirEscribible(app, cal);
  exigirCalendarioPruebas(e, cal);
  let destino = cal;
  if (args.calendario !== undefined) {
    destino = resolverCalendario(app, args.calendario as string);
    if (destino.id !== cal.id) {
      if (ev.recurringEventId) throw new ErrorApi("NO_PERMITIDO_EN_SERIE", "El evento es una instancia de una serie y Google no deja moverla a otro calendario.");
      if (destino.accountId !== cal.accountId) throw invalido("calendario", args.calendario, "un calendario de la misma cuenta que el evento");
      exigirEscribible(app, destino);
      exigirCalendarioPruebas(e, destino);
    }
  }

  const kit = app.fechas;
  const todoElDia = (args.todo_el_dia as boolean | undefined) ?? ev.isAllDay;
  let start = ev.start, end = ev.end;
  if (todoElDia) {
    if (args.inicio !== undefined || args.fin !== undefined) throw invalido("inicio", args.inicio ?? args.fin, "ausente para un evento de todo el día (usa fecha y fecha_fin)");
    if (args.fecha !== undefined || args.fecha_fin !== undefined) {
      start = args.fecha !== undefined ? dia(args.fecha as string, "fecha", kit) : kit.startOfDay(ev.start);
      const ultimo = args.fecha_fin !== undefined ? dia(args.fecha_fin as string, "fecha_fin", kit) : start;
      if (ultimo < start) throw fechaInvalida("fecha_fin", "un día igual o posterior a fecha");
      end = kit.addDays(ultimo, 1);
    } else if (!ev.isAllDay) {
      start = kit.startOfDay(ev.start);
      end = kit.addDays(start, 1);
    }
  } else {
    if (args.fecha !== undefined || args.fecha_fin !== undefined) throw invalido("fecha", args.fecha ?? args.fecha_fin, "ausente para un evento con hora (usa inicio y fin)");
    const z = args.zona as string | undefined;
    if (ev.isAllDay && (args.inicio === undefined || args.fin === undefined)) throw invalido("inicio", args.inicio ?? null, "inicio y fin, para pasar el evento a uno con hora");
    if (args.inicio !== undefined) {
      const nuevo = instante(args.inicio as string, "inicio", z);
      end = args.fin === undefined ? new Date(nuevo.getTime() + (ev.end.getTime() - ev.start.getTime())) : end;
      start = nuevo;
    }
    if (args.fin !== undefined) end = instante(args.fin as string, "fin", z);
    if (end <= start) throw fechaInvalida("fin", "una fecha y hora posterior a inicio");
  }

  const z = zona(app);
  const fechaVista = (todo: boolean, s: Date, f: Date) => (todo
    ? { fecha: diaTexto(s, z), fecha_fin: diaTexto(kit.addDays(f, -1), z) }
    : { inicio: rfc(s, z), fin: rfc(f, z) });
  const antes: Salida = {};
  if (args.titulo !== undefined && args.titulo !== ev.summary) antes.titulo = ev.summary;
  if (start.getTime() !== ev.start.getTime() || end.getTime() !== ev.end.getTime() || todoElDia !== ev.isAllDay) {
    Object.assign(antes, fechaVista(ev.isAllDay, ev.start, ev.end), { todo_el_dia: ev.isAllDay });
  }
  if (args.notas !== undefined && args.notas !== (ev.notes ?? "")) antes.notas = ev.notes ?? "";
  if (args.ubicacion !== undefined && args.ubicacion !== (ev.location ?? "")) antes.ubicacion = ev.location ?? "";
  if (destino.id !== cal.id) antes.calendario = cal.id;
  if (Object.keys(antes).length === 0) return { resultado: "confirmado", sin_cambios: true, evento: eventoCorto(app, ev), antes };

  const titulo = (args.titulo as string | undefined) ?? ev.summary;
  if (args.ensayar === true) {
    return {
      ensayo: true, antes,
      haria: { tipo: "evento", id, titulo, ...fechaVista(todoElDia, start, end), todo_el_dia: todoElDia, calendario: destino.id,
        ...(args.notas !== undefined ? { notas: args.notas } : {}), ...(args.ubicacion !== undefined ? { ubicacion: args.ubicacion } : {}) },
    };
  }
  const soloFechas = Object.keys(antes).every((k) => ["inicio", "fin", "fecha", "fecha_fin", "todo_el_dia"].includes(k)) && todoElDia === ev.isAllDay;
  const w = escrituras(app);
  const r = soloFechas
    ? await w.moverEvento(ev, start, end, { mantenerSiIncierto: true })
    : await w.actualizarEvento(ev, {
      title: titulo, start, end, calendarId: destino.id, isAllDay: todoElDia,
      ...(args.notas !== undefined ? { description: args.notas as string } : {}),
      ...(args.ubicacion !== undefined ? { location: args.ubicacion as string } : {}),
    }, { mantenerSiIncierto: true });
  if (r.resultado === "omitido") throw new ErrorApi("SIN_GOOGLE", `La cuenta del calendario '${cal.summary}' no está conectada.`);
  if (r.resultado === "rechazado") throw rechazo(`Google rechazó el cambio en "${titulo}": ${r.mensaje}`, r.reintentarEnS);
  if (r.resultado === "incierto") return incierto(r.mensaje, id, listarDia(app, start, { calendarios: [destino.id], texto: titulo }));
  const nuevo = r.evento ?? app.tienda.event(id);
  return { resultado: "confirmado", evento: nuevo ? eventoCorto(app, nuevo) : { id, titulo, calendario: destino.id }, antes };
}
