import type { App, ProveedorEscrituras } from "../app";
import { canWrite, isObjetivo, type CalendarInfo, type CalEvent, type TodoProject, type TodoTask } from "../modelo";
import type { EstadoTodoist, ResultadoTarea } from "../todoist";
import { ErrorApi } from "./errores";
import { diaTexto, rfc } from "./fechas-api";

export type Args = Record<string, unknown>;

export interface Ctx {
  cliente?: string;
  modo_pruebas?: boolean;
  semilla?: string;
  version_vista?: string;
  paso?: number;
}

export interface Entorno {
  app: App;
  todoist: EstadoTodoist | null;
  ctx: Ctx;
}

export type Salida = Record<string, unknown>;

export const CALENDARIO_PRUEBAS = "Calendario Z pruebas";
export const PREFIJO_PRUEBAS = "[sfcal-prueba]";

type ConResultado = NonNullable<ProveedorEscrituras["conResultado"]>;
export type ResultadoEscritura = Awaited<ReturnType<ConResultado["crearEvento"]>>;

export function escrituras(app: App): ConResultado {
  const r = app.escrituras.conResultado;
  if (!r) throw new ErrorApi("SIN_GOOGLE", "Las escrituras de Google no están disponibles en esta sesión.");
  return r;
}

export const zona = (app: App): string => app.fechas.zona;

export function exigirGoogle(app: App): void {
  if (app.tienda.accounts.length === 0) throw new ErrorApi("SIN_GOOGLE", "No hay ninguna cuenta de Google conectada en Calendario Z.");
}

export function exigirTodoist(t: EstadoTodoist | null): EstadoTodoist {
  if (!t?.disponible) throw new ErrorApi("SIN_TODOIST", "Todoist no está conectado en Calendario Z.");
  return t;
}

const resumenCal = (c: CalendarInfo) => ({ id: c.id, nombre: c.summary, cuenta: c.accountId, escribible: canWrite(c) });

export function resolverCalendario(app: App, valor: string): CalendarInfo {
  const cals = app.tienda.calendars;
  const porId = cals.find((c) => c.id === valor);
  if (porId) return porId;
  const porNombre = cals.filter((c) => c.summary === valor);
  if (porNombre.length === 1) return porNombre[0];
  if (porNombre.length > 1) {
    throw new ErrorApi("AMBIGUO", `Hay ${porNombre.length} calendarios llamados "${valor}".`, undefined, { candidatos: porNombre.map(resumenCal) });
  }
  throw new ErrorApi("CALENDARIO_NO_EXISTE", `No hay ningún calendario con id o nombre "${valor}".`, undefined, { calendarios: cals.map(resumenCal) });
}

export function exigirEscribible(app: App, c: CalendarInfo): void {
  if (canWrite(c)) return;
  throw new ErrorApi("CALENDARIO_SOLO_LECTURA", `El calendario '${c.summary}' no admite escrituras.`, undefined, {
    calendarios: app.tienda.calendars.filter(canWrite).map((x) => ({ id: x.id, nombre: x.summary })),
  });
}

export function exigirCalendarioPruebas(e: Entorno, c: CalendarInfo): void {
  if (e.ctx.modo_pruebas && c.summary !== CALENDARIO_PRUEBAS) {
    throw new ErrorApi("MODO_PRUEBAS_BLOQUEA", `Calendario Z está en modo pruebas y '${c.summary}' no es el calendario '${CALENDARIO_PRUEBAS}'.`);
  }
}

export function exigirTareaPruebas(e: Entorno, titulo: string): void {
  if (e.ctx.modo_pruebas && !titulo.startsWith(PREFIJO_PRUEBAS)) {
    throw new ErrorApi("MODO_PRUEBAS_BLOQUEA", `Calendario Z está en modo pruebas y la tarea no empieza por ${PREFIJO_PRUEBAS}.`);
  }
}

export function resolverProyecto(t: EstadoTodoist, valor: string): TodoProject {
  const porId = t.projects.find((p) => p.id === valor);
  if (porId) return porId;
  const porNombre = t.projects.filter((p) => p.name === valor);
  if (porNombre.length === 1) return porNombre[0];
  const proyectos = t.projects.map((p) => ({ id: p.id, nombre: p.name }));
  if (porNombre.length > 1) throw new ErrorApi("AMBIGUO", `Hay ${porNombre.length} proyectos llamados "${valor}".`, undefined, { candidatos: porNombre.map((p) => ({ id: p.id, nombre: p.name })) });
  throw new ErrorApi("PARAMETRO_INVALIDO", `No hay ningún proyecto con id o nombre "${valor}".`, "Usa uno de los ids de detalles.proyectos (o llama a sfcal_estado).", { campo: "proyecto", proyectos });
}

export async function buscarTarea(t: EstadoTodoist, id: string): Promise<{ tarea: TodoTask; completada: boolean }> {
  const activa = t.tasks.find((x) => x.id === id) ?? t.allTasks.find((x) => x.id === id);
  if (activa) return { tarea: activa, completada: false };
  const remota = await t.tareaPorId(id).catch(() => null);
  if (remota) return remota;
  const hecha = t.doneToday.find((x) => x.id === id);
  if (hecha) return { tarea: hecha, completada: true };
  throw new ErrorApi("NO_ENCONTRADO", `No hay ninguna tarea con id ${id}.`);
}

export function exigirIdDefinitivo(id: string): void {
  if (id.startsWith("tmp-")) throw new ErrorApi("ID_PENDIENTE", `El id ${id} es de una escritura que todavía no se confirmó.`);
}

export function eventoCorto(app: App, ev: CalEvent, completo = false): Salida {
  const z = zona(app);
  const cal = app.tienda.calendar(ev.calendarId);
  const fechas = ev.isAllDay
    ? { inicio: diaTexto(ev.start, z), fin: diaTexto(new Date(Math.max(ev.start.getTime(), app.fechas.addDays(ev.end, -1).getTime())), z) }
    : { inicio: rfc(ev.start, z), fin: rfc(ev.end, z) };
  return {
    tipo: "evento", id: ev.id, titulo: ev.summary, ...fechas, todo_el_dia: ev.isAllDay, calendario: ev.calendarId,
    pendiente: ev.pending, ...(cal && isObjetivo(cal) ? { hito: true } : {}),
    ...(completo ? {
      notas: ev.notes ?? "", ubicacion: ev.location ?? "", serie: ev.recurringEventId ?? null, version: ev.etag ?? null,
    } : {}),
  };
}

export function tareaCorta(app: App, t: TodoTask, completo = false, completada = false): Salida {
  const z = zona(app);
  return {
    tipo: "tarea", id: t.id, titulo: t.content,
    fecha: t.due ? (t.hasTime ? rfc(t.due, z) : diaTexto(t.due, z)) : null,
    con_hora: t.hasTime, prioridad: 5 - t.priority, proyecto: t.projectId ?? null, pendiente: t.id.startsWith("tmp-"),
    ...(completo ? {
      descripcion: t.description, etiquetas: t.labels, duracion_min: t.durationMin ?? null,
      version: completada ? "completada" : "activa",
    } : {}),
  };
}

const QUE_HACER_INCIERTO = "Llama a reconsultar_con; si no aparece, repite con la MISMA clave (nunca con otra).";

export function incierto(mensaje: string, id: string | null, reconsultar: Salida): Salida {
  return { resultado: "incierto", id_previsto: id, mensaje, que_hacer: QUE_HACER_INCIERTO, reconsultar_con: reconsultar };
}

export function rechazo(mensaje: string, reintentarEnS?: number): ErrorApi {
  if (reintentarEnS !== undefined) {
    return new ErrorApi("LIMITE_DE_PETICIONES", `El servicio pidió esperar: ${mensaje}`, undefined, { reintentar_en_s: reintentarEnS });
  }
  return new ErrorApi("RECHAZO_REMOTO", mensaje, `${mensaje}. No reintentes igual; revisa el motivo.`, { resultado: "rechazado" });
}

export function listarDia(app: App, d: Date, extra: Salida): Salida {
  const z = zona(app);
  return { herramienta: "sfcal_listar", argumentos: { desde: diaTexto(d, z), hasta: diaTexto(d, z), detalle: "completo", ...extra } };
}

export function falloTarea(r: Exclude<ResultadoTarea, { resultado: "confirmado" }>, aviso: string, reconsultar: Salida, id: string | null): Salida {
  if (r.resultado === "incierto") return incierto(r.mensaje, id, reconsultar);
  if (r.resultado === "no-existe") throw new ErrorApi("NO_ENCONTRADO", `${aviso}: ${r.mensaje}`);
  throw rechazo(`${aviso}: ${r.mensaje}`, r.reintentarEnS);
}

export function uuidDe(semilla: string): string {
  const h = semilla.padEnd(32, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const BASE32HEX = "0123456789abcdefghijklmnopqrstuv";

export function idGoogleDe(semilla: string): string {
  let bits = "";
  for (const c of semilla) bits += parseInt(c, 16).toString(2).padStart(4, "0");
  let out = "sfc";
  for (let i = 0; i + 5 <= bits.length; i += 5) out += BASE32HEX[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
