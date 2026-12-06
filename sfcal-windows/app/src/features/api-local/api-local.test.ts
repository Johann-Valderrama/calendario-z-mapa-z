import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { entornoEscrituras, type EntornoEscrituras } from "../escritura-google/pruebas";
import { activarTodoist, type EstadoTodoist } from "../todoist";
import { crearServidorFalso, fixtureDeEjemplo, transporteHacia, type ServidorFalso } from "../todoist/pruebas";
import { atender, type Respuesta } from "./atender";
import type { Ctx, Salida } from "./comun";

const PERSONAL = "personal@ejemplo.test";
const FESTIVOS = "es.co#holiday@group.v.calendar.google.com";

interface E {
  g: EntornoEscrituras;
  td: ServidorFalso;
  todoist: EstadoTodoist;
}

let abiertos: E[] = [];
afterEach(async () => {
  fijarReloj(null);
  for (const e of abiertos) await Promise.all([e.g.cerrar(), e.td.cerrar()]);
  abiertos = [];
});

async function entorno(): Promise<E> {
  const g = await entornoEscrituras();
  await g.sync.syncAll();
  await g.sync.syncAll();
  const { todoist: fx, token } = fixtureDeEjemplo();
  const td = await crearServidorFalso({ fixture: fx, token });
  const todoist = activarTodoist(g.app, { transporte: transporteHacia(td.base, token) });
  await todoist.syncTodoist();
  const e = { g, td, todoist };
  abiertos.push(e);
  return e;
}

const llamar = (e: E, h: string, args: Record<string, unknown>, ctx: Ctx = {}): Promise<Respuesta> =>
  atender({ app: e.g.app, todoist: e.todoist }, h, args, { cliente: "mcp", ...ctx });

async function ok(e: E, h: string, args: Record<string, unknown>, ctx: Ctx = {}): Promise<Salida> {
  const r = await llamar(e, h, args, ctx);
  if (!("ok" in r)) throw new Error(`esperaba ok y llegó ${JSON.stringify(r.error)}`);
  return r.ok;
}

async function codigo(e: E, h: string, args: Record<string, unknown>, ctx: Ctx = {}): Promise<string> {
  const r = await llamar(e, h, args, ctx);
  if (!("error" in r)) throw new Error(`esperaba error y llegó ${JSON.stringify(r.ok)}`);
  expect(typeof r.error.que_hacer).toBe("string");
  return r.error.codigo as string;
}

const semilla = (n: string) => n.padEnd(64, "a");
const insertsDe = (e: E) => e.g.srv.escrituras().filter((p) => p.metodo === "POST" && /\/events$/.test(p.ruta));

describe("validación estricta (convención 7)", () => {
  it("parámetro desconocido, obligatorio ausente, tipo y rango", async () => {
    const e = await entorno();
    expect(await codigo(e, "sfcal_crear_evento", { titulo: "x", calendar: PERSONAL })).toBe("PARAMETRO_DESCONOCIDO");
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-09" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_crear_tarea", { titulo: "x", prioridad: 5 })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_crear_evento", { titulo: "x".repeat(1025), inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_cambiar", { tipo: "evento", id: "x" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_inventada", {})).toBe("PARAMETRO_DESCONOCIDO");
  });
  it("una excepción interna de Calendario Z es ERROR_INTERNO, no un error de argumentos", async () => {
    const e = await entorno();
    const roto = new Proxy({}, { get() { throw new Error("estado roto"); } }) as EstadoTodoist;
    const r = await atender({ app: e.g.app, todoist: roto }, "sfcal_crear_tarea", { titulo: "x" }, { cliente: "mcp", semilla: semilla("e") });
    if (!("error" in r)) throw new Error("esperaba error");
    expect(r.error.codigo).toBe("ERROR_INTERNO");
    expect(r.error.que_hacer).toMatch(/id_correlacion/);
  });
});

describe("sfcal_estado", () => {
  it("calendarios con permiso, Todoist, zona y modo pruebas; sin correos de cuenta", async () => {
    const e = await entorno();
    const s = await ok(e, "sfcal_estado", {}, { modo_pruebas: true });
    expect(s.version_contrato).toBe("1.0");
    expect(s.zona).toBe("America/Bogota");
    expect(s.modo_pruebas).toBe(true);
    const cals = s.calendarios as { id: string; escribible: boolean; cuenta: string }[];
    expect(cals.find((c) => c.id === FESTIVOS)?.escribible).toBe(false);
    expect(cals.find((c) => c.id === PERSONAL)).toMatchObject({ escribible: true, cuenta: "personal" });
    expect((s.todoist as { disponible: boolean; proyectos: unknown[] }).proyectos).toContainEqual({ id: "p-inbox", nombre: "Inbox" });
  });
});

describe("sfcal_listar", () => {
  it("eventos y tareas del día, con contenido_no_confiable y paginación por cursor", async () => {
    const e = await entorno();
    const s = await ok(e, "sfcal_listar", { desde: "2026-12-09", hasta: "2026-12-09" });
    const items = s.items as { tipo: string; id: string; prioridad?: number }[];
    expect(s.contenido_no_confiable).toBe(true);
    expect(items.some((x) => x.tipo === "evento")).toBe(true);
    expect(items.find((x) => x.id === "t01")).toMatchObject({ tipo: "tarea", prioridad: 1, con_hora: true });
    const p1 = await ok(e, "sfcal_listar", { desde: "2026-12-09", hasta: "2026-12-09", limite: 1 });
    expect((p1.items as unknown[]).length).toBe(1);
    const p2 = await ok(e, "sfcal_listar", { desde: "2026-12-09", hasta: "2026-12-09", limite: 1, cursor: p1.siguiente_cursor });
    expect((p2.items as { id: string }[])[0].id).toBe(items[1].id);
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-09", hasta: "2026-12-10", limite: 1, cursor: p1.siguiente_cursor })).toBe("PARAMETRO_INVALIDO");
  });
  it("rango de más de 62 días, fechas al revés y sin desfase", async () => {
    const e = await entorno();
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-01", hasta: "2027-03-01" })).toBe("RANGO_DEMASIADO_GRANDE");
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-10", hasta: "2026-12-09" })).toBe("FECHA_INVALIDA");
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-09T10:00", hasta: "2026-12-10" })).toBe("FECHA_INVALIDA");
    expect(await codigo(e, "sfcal_listar", { desde: "2026-12-09", hasta: "2026-12-10", calendarios: ["No existe"] })).toBe("CALENDARIO_NO_EXISTE");
  });
  it("sin_fecha: solo tareas sin fecha, sin rango; con desde o hasta = PARAMETRO_INVALIDO", async () => {
    const e = await entorno();
    await ok(e, "sfcal_crear_tarea", { titulo: "Algún día leer" }, { semilla: semilla("20") });
    await e.todoist.syncTodoist();
    const s = await ok(e, "sfcal_listar", { sin_fecha: true, texto: "algún día" });
    const items = s.items as { titulo: string; fecha: string | null; pendiente: boolean }[];
    expect(s.contenido_no_confiable).toBe(true);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ titulo: "Algún día leer", fecha: null, pendiente: false });
    const todas = await ok(e, "sfcal_listar", { sin_fecha: true });
    expect((todas.items as { fecha: string | null }[]).every((x) => x.fecha === null)).toBe(true);
    expect(await codigo(e, "sfcal_listar", { sin_fecha: true, desde: "2026-12-09" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_listar", { sin_fecha: true, hasta: "2026-12-09" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_listar", { sin_fecha: true, incluir: "eventos" })).toBe("PARAMETRO_INVALIDO");
    expect(await codigo(e, "sfcal_listar", { hasta: "2026-12-09" })).toBe("PARAMETRO_INVALIDO");
  });
});

describe("sfcal_crear_evento", () => {
  it("el id sale de la clave: la misma clave dos veces deja un evento (409 = ya existe)", async () => {
    const e = await entorno();
    const args = { titulo: "Llamada con proveedor", inicio: "2026-12-10T10:00", fin: "2026-12-10T10:30", zona: "America/Bogota", calendario: PERSONAL };
    const a = await ok(e, "sfcal_crear_evento", args, { semilla: semilla("1") });
    expect(a.resultado).toBe("confirmado");
    const ev = a.evento as { id: string; inicio: string; pendiente: boolean };
    expect(ev.id).toMatch(/^sfc[0-9a-v]{51}$/);
    expect(ev).toMatchObject({ inicio: "2026-12-10T10:00:00-05:00", pendiente: false });
    const b = await ok(e, "sfcal_crear_evento", args, { semilla: semilla("1") });
    expect((b.evento as { id: string }).id).toBe(ev.id);
    expect(insertsDe(e).length).toBe(2);
    expect(e.g.srv.eventos(PERSONAL).filter((g) => g.summary === "Llamada con proveedor").length).toBe(1);
  });
  it("incierto (500) deja el evento pendiente, sin aviso, y trae reconsultar_con", async () => {
    const e = await entorno();
    e.g.srv.modoEscritura.rechazar = () => ({ estado: 500, cuerpo: { error: { code: 500, message: "Backend Error" } } });
    const r = await ok(e, "sfcal_crear_evento", { titulo: "Dudoso", inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00", calendario: PERSONAL }, { semilla: semilla("2") });
    expect(r.resultado).toBe("incierto");
    expect((r.reconsultar_con as { herramienta: string }).herramienta).toBe("sfcal_listar");
    const id = r.id_previsto as string;
    expect(e.g.app.tienda.event(id)?.pending).toBe(true);
    expect(e.g.app.tienda.banner).toBeNull();
  });
  it("rechazo 4xx = RECHAZO_REMOTO y revierte; solo lectura, ensayo y modo pruebas", async () => {
    const e = await entorno();
    e.g.srv.modoEscritura.rechazar = () => ({ estado: 400, cuerpo: { error: { code: 400, message: "Bad Request" } } });
    const base = { titulo: "No", inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00", calendario: PERSONAL };
    expect(await codigo(e, "sfcal_crear_evento", base, { semilla: semilla("3") })).toBe("RECHAZO_REMOTO");
    expect(e.g.app.tienda.banner).toContain("No se pudo crear");
    e.g.srv.modoEscritura.rechazar = () => ({ estado: 429, cuerpo: { error: { code: 429, message: "Rate Limit Exceeded" } } });
    expect(await codigo(e, "sfcal_crear_evento", base, { semilla: semilla("4") })).toBe("LIMITE_DE_PETICIONES");
    e.g.srv.modoEscritura.rechazar = null;
    expect(await codigo(e, "sfcal_crear_evento", { ...base, calendario: FESTIVOS })).toBe("CALENDARIO_SOLO_LECTURA");
    expect(await codigo(e, "sfcal_crear_evento", { ...base, fin: "2026-12-10T09:00:00-05:00" })).toBe("FECHA_INVALIDA");
    expect(await codigo(e, "sfcal_crear_evento", base, { modo_pruebas: true })).toBe("MODO_PRUEBAS_BLOQUEA");
    const antes = insertsDe(e).length;
    const ensayo = await ok(e, "sfcal_crear_evento", { ...base, ensayar: true });
    expect(ensayo.ensayo).toBe(true);
    expect(insertsDe(e).length).toBe(antes);
  });
  it("todo el día con fecha_fin como último día incluido", async () => {
    const e = await entorno();
    const r = await ok(e, "sfcal_crear_evento", { titulo: "Viaje", todo_el_dia: true, fecha: "2026-12-14", fecha_fin: "2026-12-16", calendario: PERSONAL }, { semilla: semilla("5") });
    expect(r.evento).toMatchObject({ inicio: "2026-12-14", fin: "2026-12-16", todo_el_dia: true });
    const ins = insertsDe(e);
    expect(JSON.parse(ins[ins.length - 1].cuerpo).end).toEqual({ date: "2026-12-17" });
  });
});

describe("sfcal_crear_tarea", () => {
  it("por sync con uuid de la clave: repetir no duplica; prioridad 1 = P1", async () => {
    const e = await entorno();
    const args = { titulo: "Pagar luz", prioridad: 1, fecha_hora: "2026-12-10T08:00:00-05:00", duracion_min: 15, proyecto: "Casa" };
    const a = await ok(e, "sfcal_crear_tarea", args, { semilla: semilla("6") });
    expect(a.tarea).toMatchObject({ titulo: "Pagar luz", prioridad: 1, proyecto: "p-casa", con_hora: true });
    const b = await ok(e, "sfcal_crear_tarea", args, { semilla: semilla("6") });
    expect((b.tarea as { id: string }).id).toBe((a.tarea as { id: string }).id);
    expect(e.td.datos.tasks.filter((t) => t.content === "Pagar luz").length).toBe(1);
    const add = e.td.peticiones.find((p) => p.ruta === "sync" && p.cuerpo.commands[0].type === "item_add")!.cuerpo.commands[0];
    expect(add.args).toMatchObject({ priority: 4, due: { date: "2026-12-10T08:00:00" }, duration: { amount: 15, unit: "minute" } });
  });
  it("modo pruebas exige el prefijo; red caída = incierto", async () => {
    const e = await entorno();
    expect(await codigo(e, "sfcal_crear_tarea", { titulo: "Real" }, { modo_pruebas: true })).toBe("MODO_PRUEBAS_BLOQUEA");
    e.td.cortar((p) => p.ruta === "sync");
    const r = await ok(e, "sfcal_crear_tarea", { titulo: "[sfcal-prueba] corte", fecha: "2026-12-10" }, { modo_pruebas: true, semilla: semilla("7") });
    expect(r.resultado).toBe("incierto");
    e.td.cortar(null);
    const otra = await ok(e, "sfcal_crear_tarea", { titulo: "[sfcal-prueba] corte", fecha: "2026-12-10" }, { modo_pruebas: true, semilla: semilla("7") });
    expect(otra.resultado).toBe("confirmado");
    expect(e.td.datos.tasks.filter((t) => t.content === "[sfcal-prueba] corte").length).toBe(1);
  });
  it("sin fecha: un corte se reintenta por dentro con el mismo uuid y no duplica", async () => {
    const e = await entorno();
    let cortes = 0;
    e.td.cortar((p) => p.ruta === "sync" && cortes++ === 0);
    const r = await ok(e, "sfcal_crear_tarea", { titulo: "Sin fecha uno" }, { semilla: semilla("21") });
    expect(r.resultado).toBe("confirmado");
    expect(e.td.datos.tasks.filter((t) => t.content === "Sin fecha uno").length).toBe(1);
  });
  it("sin fecha e incierto: reconsultar_con es una lectura (sfcal_listar sin_fecha) que muestra la tarea pendiente", async () => {
    const e = await entorno();
    e.td.cortar((p) => p.ruta === "sync");
    const r = await ok(e, "sfcal_crear_tarea", { titulo: "Sin fecha dos", proyecto: "Casa" }, { semilla: semilla("22") });
    expect(r.resultado).toBe("incierto");
    const rc = r.reconsultar_con as { herramienta: string; argumentos: Record<string, unknown> };
    expect(rc).toEqual({ herramienta: "sfcal_listar", argumentos: { sin_fecha: true, incluir: "tareas", texto: "Sin fecha dos" } });
    e.td.cortar(null);
    const vista = await ok(e, rc.herramienta, rc.argumentos);
    expect(vista.items).toEqual([expect.objectContaining({ titulo: "Sin fecha dos", pendiente: true })]);
    const otra = await ok(e, "sfcal_crear_tarea", { titulo: "Sin fecha dos", proyecto: "Casa" }, { semilla: semilla("22") });
    expect(otra.resultado).toBe("confirmado");
    expect(e.td.datos.tasks.filter((t) => t.content === "Sin fecha dos").length).toBe(1);
  });
});

describe("sfcal_cambiar", () => {
  it("mover un evento devuelve antes; si_version distinta no escribe", async () => {
    const e = await entorno();
    const c = await ok(e, "sfcal_crear_evento", { titulo: "Mover", inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00", calendario: PERSONAL }, { semilla: semilla("8") });
    const id = (c.evento as { id: string }).id;
    const r = await ok(e, "sfcal_cambiar", { tipo: "evento", id, inicio: "2026-12-10T15:00:00-05:00" }, { semilla: semilla("9") });
    expect(r.evento).toMatchObject({ inicio: "2026-12-10T15:00:00-05:00", fin: "2026-12-10T16:00:00-05:00" });
    expect(r.antes).toMatchObject({ inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00" });
    expect(r.contenido_no_confiable).toBe(true);
    expect(await codigo(e, "sfcal_cambiar", { tipo: "evento", id, titulo: "x", si_version: "\"viejo\"" })).toBe("CAMBIO_DESDE_LA_VISTA");
    expect(await codigo(e, "sfcal_cambiar", { tipo: "evento", id: "tmp-1", titulo: "x" })).toBe("ID_PENDIENTE");
    expect(await codigo(e, "sfcal_cambiar", { tipo: "evento", id: "no-existe", titulo: "x" })).toBe("NO_ENCONTRADO");
  });
  it("completar, completar otra vez (sin_cambios) y reabrir una tarea", async () => {
    const e = await entorno();
    const a = await ok(e, "sfcal_cambiar", { tipo: "tarea", id: "t02", completada: true }, { semilla: semilla("10") });
    expect(a).toMatchObject({ resultado: "confirmado", antes: { completada: false }, contenido_no_confiable: true });
    expect(e.td.datos.doneToday.some((t) => t.id === "t02")).toBe(true);
    const b = await ok(e, "sfcal_cambiar", { tipo: "tarea", id: "t02", completada: true }, { semilla: semilla("11") });
    expect(b.sin_cambios).toBe(true);
    const c = await ok(e, "sfcal_cambiar", { tipo: "tarea", id: "t02", completada: false }, { semilla: semilla("12") });
    expect(c).toMatchObject({ resultado: "confirmado", antes: { completada: true } });
    expect(e.td.datos.tasks.some((t) => t.id === "t02")).toBe(true);
  });
});

describe("sfcal_borrar", () => {
  it("paso 1 no borra y entrega la versión vista; paso 2 con otra versión = CAMBIO_DESDE_LA_VISTA", async () => {
    const e = await entorno();
    const c = await ok(e, "sfcal_crear_evento", { titulo: "Borrar", inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T11:00:00-05:00", calendario: PERSONAL }, { semilla: semilla("13") });
    const id = (c.evento as { id: string }).id;
    const p1 = await ok(e, "sfcal_borrar", { tipo: "evento", id }, { paso: 1 });
    expect(p1.se_borraria).toMatchObject({ id, titulo: "Borrar" });
    const version = (p1._borrar as { version: string }).version;
    expect(version).not.toBe("");
    expect(await codigo(e, "sfcal_borrar", { tipo: "evento", id }, { version_vista: "\"otra\"", semilla: semilla("14") })).toBe("CAMBIO_DESDE_LA_VISTA");
    const p2 = await ok(e, "sfcal_borrar", { tipo: "evento", id }, { version_vista: version, semilla: semilla("14") });
    expect(p2).toEqual({ resultado: "confirmado", ya_borrado: false, contenido_no_confiable: true });
    expect(e.g.srv.evento(PERSONAL, id)?.status).toBe("cancelled");
    const otra = await ok(e, "sfcal_borrar", { tipo: "evento", id }, { version_vista: version, semilla: semilla("15") });
    expect(otra).toEqual({ resultado: "confirmado", ya_borrado: true, contenido_no_confiable: true });
    expect(await codigo(e, "sfcal_borrar", { tipo: "evento", id: "t", }, { paso: 1 })).toBe("NO_ENCONTRADO");
  });
  it("una tarea: paso 1 y paso 2; Todoist dice que ya no existe = ya_borrado", async () => {
    const e = await entorno();
    const p1 = await ok(e, "sfcal_borrar", { tipo: "tarea", id: "t03" }, { paso: 1 });
    expect(p1._borrar).toEqual({ tipo: "tarea", id: "t03", version: "activa" });
    const p2 = await ok(e, "sfcal_borrar", { tipo: "tarea", id: "t03" }, { version_vista: "activa", semilla: semilla("16") });
    expect(p2).toEqual({ resultado: "confirmado", ya_borrado: false, contenido_no_confiable: true });
    expect(e.td.datos.tasks.some((t) => t.id === "t03")).toBe(false);
  });
});
