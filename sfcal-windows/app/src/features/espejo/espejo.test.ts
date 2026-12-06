import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { fechasEjemplo } from "../app/pruebas";
import type { TodoTask } from "../modelo";
import { clienteDelEspejo, DESCRIPCION_ESPEJO, espejoDe } from "./index";
import { entornoEspejo, type EntornoEspejo } from "./pruebas";
import { ID_ESPEJO, type PeticionRegistrada } from "./servidor-espejo-falso.mjs";

let entorno: EntornoEspejo | null = null;
afterEach(async () => {
  fijarReloj(null);
  await entorno?.cerrar();
  entorno = null;
});
const crear = async (o: Parameters<typeof entornoEspejo>[0] = {}) => (entorno = await entornoEspejo(o));

const RUTA_EVENTOS = `/calendar/v3/calendars/${encodeURIComponent(ID_ESPEJO)}/events`;
const Z = "America/Bogota";
const conHora = (id: string, content: string, ini: string, fin: string) => ({
  summary: `○ ${content}`, description: DESCRIPCION_ESPEJO, extendedProperties: { private: { todoistId: id } },
  start: { dateTime: ini, timeZone: Z }, end: { dateTime: fin, timeZone: Z },
});
const diaEntero = (id: string, content: string, ini: string, fin: string) => ({
  summary: `○ ${content}`, description: DESCRIPCION_ESPEJO, extendedProperties: { private: { todoistId: id } },
  start: { date: ini }, end: { date: fin },
});
const anulando = (ev: Record<string, unknown>, nulos: Record<string, null>) => ({
  ...ev, start: { ...(ev.start as object), ...nulos }, end: { ...(ev.end as object), ...nulos },
});
const ESPERADOS = [
  diaEntero("t04", "Pagar factura de luz", "2026-12-07", "2026-12-08"),
  conHora("t14", "Regar las plantas", "2026-12-08T12:30:00Z", "2026-12-08T13:00:00Z"),
  diaEntero("t03", "Comprar regalo de Ana", "2026-12-09", "2026-12-10"),
  conHora("t01", "Escribir el informe", "2026-12-09T14:00:00Z", "2026-12-09T15:30:00Z"),
  conHora("t02", "Llamar al contador", "2026-12-09T16:00:00Z", "2026-12-09T16:30:00Z"),
  conHora("t05", "Preparar demo", "2026-12-10T15:00:00Z", "2026-12-10T15:30:00Z"),
  conHora("t13", "Enviar reporte semanal", "2026-12-11T22:00:00Z", "2026-12-11T22:45:00Z"),
  diaEntero("t07", "Mudanza de oficina", "2026-12-12", "2026-12-13"),
  conHora("t15", "Llamar a mamá", "2026-12-13T17:00:00Z", "2026-12-13T17:30:00Z"),
  diaEntero("t11", "Comprar regalos de Navidad", "2026-12-20", "2026-12-21"),
  diaEntero("t12", "Renovar pasaporte", "2027-01-05", "2027-01-06"),
];

const escrituras = (e: EntornoEspejo, desde = 0) => e.google.escrituras().slice(desde);
const cuerpo = (p: PeticionRegistrada) => JSON.parse(p.cuerpo) as Record<string, unknown>;
const resumen = (ps: PeticionRegistrada[]) => ps.map((p) => `${p.metodo} ${p.ruta}`);
const espejoDeTarea = (e: EntornoEspejo, id: string) =>
  e.google.eventosEspejo().filter((g) => (g.extendedProperties as { private?: Record<string, string> } | undefined)?.private?.todoistId === id);
const tarea = (e: EntornoEspejo, id: string) => e.td.tasks.find((t) => t.id === id)!;
const tareaServidor = (e: EntornoEspejo, id: string) => e.todoist.datos.tasks.find((t) => t.id === id);

describe("primera corrida (D-5.4, D-5.5, D-5.7 a D-5.13)", () => {
  it("crea el calendario, le pone color, guarda el id y crea un evento por tarea con fecha con el cuerpo exacto", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const w = escrituras(e);
    expect(resumen(w.slice(0, 2))).toEqual([
      "POST /calendar/v3/calendars",
      `PATCH /calendar/v3/users/me/calendarList/${encodeURIComponent(ID_ESPEJO)}`,
    ]);
    expect(cuerpo(w[0])).toEqual({ summary: "Tareas · Todoist" });
    expect(cuerpo(w[1])).toEqual({ colorId: "3" });
    expect(e.google.espejo).toMatchObject({ creado: true, creaciones: 1, colorId: "3" });
    expect(resumen(w.slice(2))).toEqual(ESPERADOS.map(() => `POST ${RUTA_EVENTOS}`));
    expect(w.slice(2).map(cuerpo)).toEqual(ESPERADOS);
    expect(w.every((p) => p.cuenta === "personal" && p.contentType === "application/json")).toBe(true);
    for (let i = 3; i < w.length; i++) expect(w[i].instante).toBeGreaterThanOrEqual(w[i - 1].instante);
    const lectura = e.google.peticiones.find((p) => p.metodo === "GET" && p.ruta === RUTA_EVENTOS)!;
    expect(lectura.consulta).toEqual({
      singleEvents: "true", showDeleted: "true", maxResults: "2500",
      timeMin: "2026-09-10T05:00:00Z", timeMax: "2028-01-13T05:00:00Z",
    });
    expect(e.app.preferencias.actual.mirrorCalendar).toBe(ID_ESPEJO);
    expect(e.almacen.prefsGuardadas[e.almacen.prefsGuardadas.length - 1]?.mirrorCalendar).toBe(ID_ESPEJO);
    expect(espejoDe(e.app)?.calendarId).toBe(ID_ESPEJO);
    expect(e.google.eventosEspejo()).toHaveLength(11);
  });

  it("una segunda corrida sin cambios no escribe nada (ni lista calendarios: el id quedó en memoria)", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    const listas = e.google.peticiones.filter((p) => p.ruta.endsWith("calendarList")).length;
    await e.td.syncTodoist();
    expect(escrituras(e, n)).toEqual([]);
    expect(e.google.peticiones.filter((p) => p.ruta.endsWith("calendarList")).length).toBe(listas);
  });

  it("si el calendario ya existe en la lista lo usa (por summary exacto) y guarda su id, sin crear otro", async () => {
    const e = await crear({ espejoExiste: true });
    await e.td.syncTodoist();
    expect(escrituras(e).some((p) => p.ruta === "/calendar/v3/calendars")).toBe(false);
    expect(escrituras(e).some((p) => p.ruta.includes("calendarList"))).toBe(false);
    expect(e.app.preferencias.actual.mirrorCalendar).toBe(ID_ESPEJO);
    expect(e.google.eventosEspejo()).toHaveLength(11);
  });

  it("con un id guardado no lista calendarios ni lo valida (D-5.4)", async () => {
    const e = await crear({ espejoExiste: true, mirrorCalendar: ID_ESPEJO });
    await e.td.syncTodoist();
    expect(e.google.peticiones.some((p) => p.ruta.endsWith("calendarList"))).toBe(false);
    expect(e.google.eventosEspejo()).toHaveLength(11);
  });

  it("Calendario Z no muestra el calendario espejo: el refresco de calendarios de 3b lo filtra (D-5.6)", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    await e.sync.refreshCalendars();
    expect(e.app.tienda.calendars.length).toBeGreaterThan(0);
    expect(e.app.tienda.calendars.some((c) => c.id === ID_ESPEJO || c.summary === "Tareas · Todoist")).toBe(false);
  });
});

describe("cambios en las tareas (D-5.14, D-5.15)", () => {
  it("cambio de título o de fecha: PATCH con el cuerpo completo solo de esas tareas", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    const ids = Object.fromEntries(["t01", "t02"].map((t) => [t, espejoDeTarea(e, t)[0].id as string]));
    tareaServidor(e, "t02")!.content = "Llamar al contador YA";
    tareaServidor(e, "t01")!.due = { date: "2026-12-10T09:00:00" };
    await e.td.syncTodoist();
    const w = escrituras(e, n);
    expect(resumen(w)).toEqual([`PATCH ${RUTA_EVENTOS}/${ids.t02}`, `PATCH ${RUTA_EVENTOS}/${ids.t01}`]);
    expect(cuerpo(w[0])).toEqual(conHora("t02", "Llamar al contador YA", "2026-12-09T16:00:00Z", "2026-12-09T16:30:00Z"));
    expect(cuerpo(w[1])).toEqual(conHora("t01", "Escribir el informe", "2026-12-10T14:00:00Z", "2026-12-10T15:30:00Z"));
    expect(espejoDeTarea(e, "t02")[0].summary).toBe("○ Llamar al contador YA");
  });

  it("pasar de con hora a sin hora parcha; cambiar solo la duración, o mover la hora 60 s o menos, NO", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    tareaServidor(e, "t13")!.duration = { amount: 120, unit: "minute" };
    tareaServidor(e, "t15")!.due = { date: "2026-12-13T12:01:00" };
    tareaServidor(e, "t05")!.due = { date: "2026-12-10" };
    await e.td.syncTodoist();
    const w = escrituras(e, n);
    expect(resumen(w)).toEqual([`PATCH ${RUTA_EVENTOS}/${espejoDeTarea(e, "t05")[0].id}`]);
    expect(cuerpo(w[0])).toEqual(anulando(diaEntero("t05", "Preparar demo", "2026-12-10", "2026-12-11"), { dateTime: null, timeZone: null }));
  });

  it("pasar de sin hora a con hora anula el campo `date` del evento (Google real rechaza el PATCH si no)", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    tareaServidor(e, "t04")!.due = { date: "2026-12-07T10:00:00" };
    await e.td.syncTodoist();
    const w = escrituras(e, n);
    expect(resumen(w)).toEqual([`PATCH ${RUTA_EVENTOS}/${espejoDeTarea(e, "t04")[0].id}`]);
    expect(cuerpo(w[0])).toEqual(anulando(conHora("t04", "Pagar factura de luz", "2026-12-07T15:00:00Z", "2026-12-07T15:30:00Z"), { date: null }));
  });

  it("una tarea completada, borrada o sin fecha pierde su evento (DELETE); las demás quedan", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const ids = Object.fromEntries(["t02", "t03", "t11"].map((t) => [t, espejoDeTarea(e, t)[0].id as string]));
    let n = escrituras(e).length;
    await e.td.completeTask(tarea(e, "t02"));
    expect(escrituras(e, n)).toEqual([]);
    tareaServidor(e, "t11")!.due = null;
    await e.td.syncTodoist();
    expect(resumen(escrituras(e, n))).toEqual([`DELETE ${RUTA_EVENTOS}/${ids.t02}`, `DELETE ${RUTA_EVENTOS}/${ids.t11}`]);
    expect(escrituras(e, n).every((p) => p.cuerpo === "" && p.contentType === null)).toBe(true);
    n = escrituras(e).length;
    await e.td.deleteTask(tarea(e, "t03"));
    expect(resumen(escrituras(e, n))).toEqual([`DELETE ${RUTA_EVENTOS}/${ids.t03}`]);
    expect(e.google.eventosEspejo()).toHaveLength(8);
    expect(espejoDeTarea(e, "t02")).toEqual([]);
  });

  it("crear una tarea con fecha reconcilia y crea su evento con la duración real (D-5.11, D-5.18)", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    const kit = fechasEjemplo();
    await e.td.createTask({ content: "Nueva", description: "", priority: 1, labels: [], due: kit.fecha(2026, 12, 15, 14), hasTime: true, durationMin: 40 });
    const w = escrituras(e, n);
    expect(resumen(w)).toEqual([`POST ${RUTA_EVENTOS}`]);
    const nueva = e.td.tasks.find((t) => t.content === "Nueva")!;
    expect(cuerpo(w[0])).toEqual(conHora(nueva.id, "Nueva", "2026-12-15T19:00:00Z", "2026-12-15T19:40:00Z"));
  });

  it("M8b2-1: 851 eventos cancelados con todoistId no generan ningún DELETE, y uno cancelado no impide recrear el de una tarea viva", async () => {
    const e = await crear({ espejoExiste: true, mirrorCalendar: ID_ESPEJO });
    for (let i = 0; i < 851; i++) {
      e.google.poner(ID_ESPEJO, { id: `viejo${i}`, status: "cancelled", extendedProperties: { private: { todoistId: i === 0 ? "t01" : `borrada${i}` } } });
    }
    await e.td.syncTodoist();
    const w = escrituras(e);
    expect(w.filter((p) => p.metodo === "DELETE")).toEqual([]);
    expect(w.filter((p) => p.metodo === "POST")).toHaveLength(11);
    expect(w.filter((p) => p.metodo === "PATCH")).toEqual([]);
    expect(espejoDeTarea(e, "t01")).toHaveLength(1);
  });

  it("una tarea con pendingDone o fuera de la ventana no se proyecta y su espejo se borra (D-5.9)", async () => {
    const e = await crear();
    await e.td.syncTodoist();
    const n = escrituras(e).length;
    const ids = ["t01", "t12"].map((t) => espejoDeTarea(e, t)[0].id as string);
    const tasks: TodoTask[] = e.td.tasks.map((t) =>
      t.id === "t01" ? { ...t, pendingDone: true } : t.id === "t12" ? { ...t, due: new Date(Date.UTC(2028, 1, 1)) } : t);
    const r = await espejoDe(e.app)!.reconcile(clienteDelEspejo(e.app)!, tasks, e.app.tienda.windowFrom, e.app.tienda.windowTo);
    expect(r).toBe(ID_ESPEJO);
    expect(resumen(escrituras(e, n))).toEqual(ids.map((id) => `DELETE ${RUTA_EVENTOS}/${id}`));
  });

  it("los eventos del calendario espejo sin la huella todoistId no se tocan jamás (D-5.8)", async () => {
    const e = await crear({ espejoExiste: true });
    e.google.poner(ID_ESPEJO, { id: "ajeno1", status: "confirmed", summary: "○ Llamar al contador", start: { dateTime: "2026-12-09T16:00:00Z" }, end: { dateTime: "2026-12-09T16:30:00Z" } });
    e.google.poner(ID_ESPEJO, { id: "ajeno2", status: "confirmed", summary: "Otro", extendedProperties: { private: { otro: "x" } }, start: { date: "2026-12-09" }, end: { date: "2026-12-10" } });
    await e.td.syncTodoist();
    await e.td.syncTodoist();
    expect(escrituras(e).some((p) => p.ruta.includes("ajeno"))).toBe(false);
    expect(e.google.eventosEspejo().filter((g) => String(g.id).startsWith("ajeno"))).toHaveLength(2);
  });
});

describe("mejor esfuerzo (D-5.13, D-5.15, D-5.17)", () => {
  it("un POST rechazado se ignora y sigue con las demás tareas", async () => {
    const e = await crear({ espejoExiste: true });
    let rechazados = 0;
    e.google.modoEscritura.rechazar = (p) => (p.metodo === "POST" && rechazados++ < 2 ? { estado: 500, cuerpo: { error: { code: 500, message: "falla" } } } : null);
    await e.td.syncTodoist();
    expect(escrituras(e).filter((p) => p.metodo === "POST")).toHaveLength(11);
    expect(e.google.eventosEspejo()).toHaveLength(9);
    expect(e.td.error).toBeNull();
    e.google.modoEscritura.rechazar = null;
    await e.td.syncTodoist();
    expect(e.google.eventosEspejo()).toHaveLength(11);
  });

  it("si falla la lista de la ventana o la creación del calendario no escribe nada y devuelve null", async () => {
    const e = await crear({ espejoExiste: true });
    e.google.modo.rechazar = ((prev) => (p: PeticionRegistrada) =>
      p.metodo === "GET" && p.ruta === RUTA_EVENTOS ? { estado: 503, cuerpo: { error: { code: 503 } } } : prev!(p))(e.google.modo.rechazar);
    const r = await espejoDe(e.app)!.reconcile(clienteDelEspejo(e.app)!, e.td.tasks, e.app.tienda.windowFrom, e.app.tienda.windowTo);
    expect(r).toBeNull();
    await e.td.syncTodoist();
    expect(escrituras(e)).toEqual([]);
    expect(e.td.error).toBeNull();

    const f = await crear();
    f.google.modoEscritura.rechazar = (p) => (p.ruta === "/calendar/v3/calendars" ? { estado: 403, cuerpo: { error: { code: 403 } } } : null);
    await f.td.syncTodoist();
    expect(resumen(escrituras(f))).toEqual(["POST /calendar/v3/calendars"]);
    expect(f.app.preferencias.actual.mirrorCalendar).toBeNull();
  });

  it("el color es mejor esfuerzo: si su PATCH falla el calendario se usa igual", async () => {
    const e = await crear();
    e.google.modoEscritura.rechazar = (p) => (p.ruta.includes("calendarList") ? { estado: 500, cuerpo: {} } : null);
    await e.td.syncTodoist();
    expect(e.app.preferencias.actual.mirrorCalendar).toBe(ID_ESPEJO);
    expect(e.google.eventosEspejo()).toHaveLength(11);
  });
});

describe("cuándo existe el espejo (D-5.1)", () => {
  it("sin token de Todoist no se crea el espejo y no sale nada a Google", async () => {
    const e = await crear({ sinTodoist: true });
    expect(espejoDe(e.app)).toBeNull();
    await e.td.syncTodoist();
    expect(e.google.peticiones).toEqual([]);
    expect(e.todoist.peticiones).toEqual([]);
  });

  it("sin cuenta de Google no hace nada (Todoist sí sincroniza)", async () => {
    const e = await crear({ cuentas: [] });
    expect(clienteDelEspejo(e.app)).toBeNull();
    await e.td.syncTodoist();
    expect(e.td.tasks).toHaveLength(11);
    expect(e.google.peticiones).toEqual([]);
    expect(e.app.preferencias.actual.mirrorCalendar).toBeNull();
  });

  it("usa la cuenta \"personal\" aunque no sea la primera; sin ella, la primera", async () => {
    const e = await crear({ cuentas: [{ id: "trabajo", email: "trabajo@ejemplo.test" }, { id: "personal", email: "personal@ejemplo.test" }] });
    expect(clienteDelEspejo(e.app)?.accountId).toBe("personal");
    await e.cerrar();
    const f = await crear({ cuentas: [{ id: "trabajo", email: "trabajo@ejemplo.test" }] });
    expect(clienteDelEspejo(f.app)?.accountId).toBe("trabajo");
    await f.td.syncTodoist();
    expect(f.google.peticiones.filter((p) => p.ruta.includes("calendarList")).every((p) => p.cuenta === "trabajo")).toBe(true);
  });
});

describe("defectos del original que se copian (SPEC, dudas 6 y 7 de C/D)", () => {
  it("un id guardado de un calendario que ya no existe hace fallar el espejo en silencio para siempre (duda 6)", async () => {
    const e = await crear({ mirrorCalendar: "borrado@group.calendar.google.com" });
    await e.td.syncTodoist();
    await e.td.syncTodoist();
    const gets = e.google.peticiones.filter((p) => p.ruta.includes("borrado"));
    expect(gets).toHaveLength(2);
    expect(e.google.peticiones.some((p) => p.ruta.endsWith("calendarList"))).toBe(false);
    expect(escrituras(e)).toEqual([]);
    expect(e.app.preferencias.actual.mirrorCalendar).toBe("borrado@group.calendar.google.com");
  });

  it("dos reconcile a la vez dejan un solo evento de una tarea nueva (EX-1.6, duda 7)", async () => {
    const e = await crear({ espejoExiste: true, mirrorCalendar: ID_ESPEJO });
    await e.td.syncTodoist();
    e.todoist.datos.tasks.push({ id: "t99", content: "Nueva a la vez", description: "", labels: [], project_id: "p-inbox", section_id: null, due: { date: "2026-12-16" }, priority: 1, duration: null });
    await e.td.syncTodoist();
    e.google.borrar(ID_ESPEJO, espejoDeTarea(e, "t99")[0].id as string);
    const tasks = e.td.tasks;
    const espejo = espejoDe(e.app)!;
    const c = clienteDelEspejo(e.app)!;
    const { windowFrom: desde, windowTo: hasta } = e.app.tienda;
    await Promise.all([espejo.reconcile(c, tasks, desde, hasta), espejo.reconcile(c, tasks, desde, hasta)]);
    expect(espejoDeTarea(e, "t99")).toHaveLength(1);
    expect(e.google.eventosEspejo()).toHaveLength(12);
    await e.td.syncTodoist();
    expect(espejoDeTarea(e, "t99")).toHaveLength(1);
    e.todoist.datos.tasks = e.todoist.datos.tasks.filter((t) => t.id !== "t99");
    await e.td.syncTodoist();
    expect(espejoDeTarea(e, "t99")).toHaveLength(0);
  });

  it("dos ensure a la vez crean un solo calendario espejo (EX-1.6)", async () => {
    const e = await crear();
    const espejo = espejoDe(e.app)!;
    const c = clienteDelEspejo(e.app)!;
    const { windowFrom: desde, windowTo: hasta } = e.app.tienda;
    const ids = await Promise.all([espejo.reconcile(c, [], desde, hasta), espejo.reconcile(c, [], desde, hasta)]);
    expect(ids).toEqual([ID_ESPEJO, ID_ESPEJO]);
    expect(e.google.peticiones.filter((p) => p.metodo === "POST" && p.ruta === "/calendar/v3/calendars")).toHaveLength(1);
    expect(e.google.espejo.creaciones).toBe(1);
  });
});
