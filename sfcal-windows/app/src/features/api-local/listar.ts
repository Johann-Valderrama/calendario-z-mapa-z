import type { TodoTask } from "../modelo";
import { ErrorApi, fechaInvalida, invalido } from "./errores";
import { eventoCorto, exigirGoogle, exigirTodoist, resolverCalendario, resolverProyecto, tareaCorta, type Args, type Entorno, type Salida } from "./comun";
import { dia, esDia, instante } from "./fechas-api";

const MAX_DIAS = 62;
const LIMITE = 50;

function huella(args: Args): string {
  const filtros = Object.fromEntries(Object.entries(args).filter(([k]) => k !== "cursor" && k !== "limite").sort(([a], [b]) => a.localeCompare(b)));
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(filtros)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(36);
}

const cursorDe = (o: number, h: string) => btoa(JSON.stringify({ o, h }));

function desdeCursor(c: string, h: string): number {
  try {
    const v = JSON.parse(atob(c)) as { o?: unknown; h?: unknown };
    if (Number.isInteger(v.o) && (v.o as number) >= 0 && v.h === h) return v.o as number;
  } catch { }
  throw invalido("cursor", c, "el siguiente_cursor de una página anterior, con los mismos filtros");
}

function extremo(s: string, campo: string, e: Entorno, fin: boolean): Date {
  if (esDia(s)) {
    const d = dia(s, campo, e.app.fechas);
    return fin ? e.app.fechas.addDays(d, 1) : d;
  }
  return instante(s, campo);
}

function sinFecha(e: Entorno, args: Args): Salida {
  for (const k of ["desde", "hasta", "calendarios"] as const) {
    if (args[k] !== undefined) throw invalido(k, args[k], "ausente con sin_fecha: true (las tareas sin fecha no tienen rango)");
  }
  if (args.incluir !== undefined && args.incluir !== "tareas") throw invalido("incluir", args.incluir, "\"tareas\" o ausente con sin_fecha: true");
  const t = exigirTodoist(e.todoist);
  const proyecto = args.proyecto !== undefined ? resolverProyecto(t, args.proyecto as string).id : undefined;
  const texto = (args.texto as string | undefined)?.toLocaleLowerCase();
  const completo = args.detalle === "completo";
  const items = [...new Map<string, TodoTask>([...t.allTasks, ...t.tasks].map((x) => [x.id, x])).values()]
    .filter((x) => !x.due && (proyecto === undefined || x.projectId === proyecto) && (!texto || coincide(texto, x.content, x.description)))
    .map((x) => tareaCorta(e.app, x, completo));
  return pagina(items, args);
}

function pagina(items: Salida[], args: Args, avisos: string[] = []): Salida {
  const h = huella(args);
  const desdeN = args.cursor === undefined ? 0 : desdeCursor(args.cursor as string, h);
  const limite = (args.limite as number | undefined) ?? LIMITE;
  const hay = desdeN + limite < items.length;
  return {
    items: items.slice(desdeN, desdeN + limite), total: items.length, siguiente_cursor: hay ? cursorDe(desdeN + limite, h) : null,
    contenido_no_confiable: true, ...(avisos.length ? { avisos } : {}),
  };
}

export async function sfcalListar(e: Entorno, args: Args): Promise<Salida> {
  const { app } = e;
  if (args.sin_fecha === true) return sinFecha(e, args);
  for (const k of ["desde", "hasta"] as const) {
    if (args[k] === undefined) throw invalido(k, null, "obligatorio salvo con sin_fecha: true");
  }
  const desde = extremo(args.desde as string, "desde", e, false);
  const hasta = extremo(args.hasta as string, "hasta", e, true);
  if (hasta <= desde) throw fechaInvalida("hasta", "una fecha posterior a desde");
  if (hasta.getTime() - desde.getTime() > MAX_DIAS * 86_400_000 + 3_600_000) {
    throw new ErrorApi("RANGO_DEMASIADO_GRANDE", `El rango pasa de ${MAX_DIAS} días.`);
  }
  const incluir = (args.incluir as string | undefined) ?? "todo";
  const texto = (args.texto as string | undefined)?.toLocaleLowerCase();
  const completo = args.detalle === "completo";

  const items: { t: number; s: Salida }[] = [];
  const avisos: string[] = [];
  if (incluir !== "tareas") {
    if (incluir === "eventos" || args.calendarios !== undefined) exigirGoogle(app);
    const cals = args.calendarios !== undefined
      ? (args.calendarios as string[]).map((c) => resolverCalendario(app, c))
      : app.tienda.visibleCalendars();
    if (app.tienda.accounts.length === 0) avisos.push("Google no está conectado: no hay eventos.");
    const vistos = new Set<string>();
    for (const cal of cals) {
      if (vistos.has(cal.id)) continue;
      vistos.add(cal.id);
      for (const ev of app.tienda.eventsByCalendar[cal.id] ?? []) {
        if (ev.status === "cancelled" || ev.start >= hasta || ev.end <= desde) continue;
        if (texto && !coincide(texto, ev.summary, ev.notes)) continue;
        items.push({ t: ev.start.getTime(), s: eventoCorto(app, ev, completo) });
      }
    }
  }
  if (incluir !== "eventos") {
    const t = incluir === "tareas" || args.proyecto !== undefined ? exigirTodoist(e.todoist) : e.todoist?.disponible ? e.todoist : null;
    if (!t) avisos.push("Todoist no está conectado: no hay tareas.");
    else {
      const proyecto = args.proyecto !== undefined ? resolverProyecto(t, args.proyecto as string).id : undefined;
      const todas = new Map<string, TodoTask>([...t.allTasks, ...t.tasks].map((x) => [x.id, x]));
      for (const tarea of todas.values()) {
        if (!tarea.due || tarea.due >= hasta || tarea.due < desde) continue;
        if (proyecto !== undefined && tarea.projectId !== proyecto) continue;
        if (texto && !coincide(texto, tarea.content, tarea.description)) continue;
        items.push({ t: tarea.due.getTime(), s: tareaCorta(app, tarea, completo) });
      }
    }
  }
  items.sort((a, b) => a.t - b.t);
  return pagina(items.map((x) => x.s), args, avisos);
}

function coincide(texto: string, ...campos: (string | undefined)[]): boolean {
  return campos.some((c) => c?.toLocaleLowerCase().includes(texto));
}
