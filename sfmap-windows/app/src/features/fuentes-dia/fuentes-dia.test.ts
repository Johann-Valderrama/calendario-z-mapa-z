import { describe, expect, test } from "vitest";
import { crearDateKit } from "../dia";
import {
  aTareaDia, cerrarTarea, crearCiclo, estadoVacio, fresca, huella, leerCompletadas, leerEventos, leerFiltro, leerHabitos, leerTareas, selloCabecera, ventana,
  type Servicio,
} from "./index";
import type { ArchivoSfcal, CalendarioCrudo, CompletadasCrudas, TareasCrudas } from "./tipos";

const kit = crearDateKit("America/Bogota");
const bogota = (y: number, mo: number, d: number, h = 12, mi = 0) => kit.fecha(y, mo, d, h, mi);

const sinTokens: CalendarioCrudo = { valor: null, calendarios: [], fallo: "sin token de Calendario Z en %APPDATA%\\calendario-z" };
const sinTareas: TareasCrudas = { valor: null, proyectos: {}, secciones: {}, fallo: "sin TODOIST_API_TOKEN" };
const ausente = (n: string): ArchivoSfcal => ({ ruta: `%APPDATA%\\calendario-z\\${n}`, estado: "ausente", texto: null, mtimeMs: null });

function servicio(parcial: Partial<Servicio> = {}): Servicio & { llamadas: string[] } {
  const llamadas: string[] = [];
  const marca = <T>(n: string, f: () => Promise<T>) => async () => { llamadas.push(n); return f(); };
  return {
    llamadas,
    calendario: parcial.calendario ?? marca("calendario", async () => sinTokens),
    tareas: parcial.tareas ?? marca("tareas", async () => sinTareas),
    completadas: parcial.completadas ?? marca("completadas", async (): Promise<CompletadasCrudas> => ({ valor: null, fallo: "sin token" })),
    cerrarTarea: parcial.cerrarTarea ?? (async () => null),
    archivo: parcial.archivo ?? (async (n) => ausente(n === "habitos" ? "habitos.json" : "filtro-tareas.json")),
    cuentas: async () => ({ cuentas: [], ocultos: 0 }),
  };
}

const crudoCalendario = (): CalendarioCrudo => ({
  valor: [
    { calendarioId: "c1", cuenta: "personal", evento: { id: "b", summary: "Segundo", start: { dateTime: "2026-12-09T15:00:00Z" }, end: { dateTime: "2026-12-09T16:00:00Z" } } },
    { calendarioId: "c1", cuenta: "personal", evento: { id: "a", summary: "Primero", start: { dateTime: "2026-12-09T14:00:00Z" } } },
    { calendarioId: "c1", cuenta: "personal", evento: { id: "x", status: "cancelled", start: { date: "2026-12-09" } } },
    { calendarioId: "c1", cuenta: "personal", evento: { id: "d", start: { date: "2026-12-09" }, end: { date: "2026-12-10" } } },
  ],
  calendarios: [{ id: "c1", cuenta: "personal", resumen: "Objetivo semana", colorFondo: "#111111", colorTexto: "#ffffff", rol: "owner", primario: true }],
  fallo: null,
});

describe("calendario", () => {
  test("sin Calendario Z o sin cuentas: sin lectura con motivo y nunca una lista vacia", async () => {
    const r = await leerEventos(servicio(), kit, () => new Date(), bogota(2026, 12, 1), bogota(2026, 12, 20));
    expect(r.lectura.valor).toBeUndefined();
    expect(r.lectura.alDia).toBeUndefined();
    expect(r.lectura.fallo).toBe("sin token de Calendario Z en %APPDATA%\\calendario-z");
    expect(r.calendarios).toEqual([]);
    expect(selloCabecera(r.lectura, 300_000, new Date(), kit)).toEqual({ texto: "sin dato · sin token de Calendario Z en %APPDATA%", rojo: true });
  });

  test("si el servicio revienta, es un fallo y no una agenda vacia", async () => {
    const srv = servicio({ calendario: async () => { throw new Error("boom"); } });
    const r = await leerEventos(srv, kit, () => new Date(), bogota(2026, 12, 1), bogota(2026, 12, 20));
    expect(r.lectura.valor).toBeUndefined();
    expect(r.lectura.fallo).toContain("boom");
  });

  test("ordena por inicio y por id, descarta cancelados, marca todo el dia, fija la hora de lectura", async () => {
    const ahora = new Date(2026, 11, 9, 10, 0, 0);
    let pedido: string[] = [];
    const srv = servicio({ calendario: async (d, h) => { pedido = [d, h]; return crudoCalendario(); } });
    const r = await leerEventos(srv, kit, () => ahora, bogota(2026, 12, 1, 0), bogota(2026, 12, 20, 0));
    expect(pedido).toEqual(["2026-12-01T05:00:00Z", "2026-12-20T05:00:00Z"]);
    expect(r.lectura.valor!.map((e) => e.id)).toEqual(["d", "a", "b"]);
    expect(r.lectura.valor!.find((e) => e.id === "a")!.end.getTime() - r.lectura.valor!.find((e) => e.id === "a")!.start.getTime()).toBe(3_600_000);
    expect(r.lectura.valor!.find((e) => e.id === "d")!.isAllDay).toBe(true);
    expect(r.lectura.alDia).toBe(ahora);
    expect(r.calendarios[0]).toEqual({ id: "c1", accountId: "personal", summary: "Objetivo semana", bgColorHex: "#111111", fgColorHex: "#ffffff", accessRole: "owner", isPrimary: true });
  });

  test("una cuenta con fallo deja el dato y el motivo", async () => {
    const srv = servicio({ calendario: async () => ({ ...crudoCalendario(), fallo: "mala: HTTP 400" }) });
    const r = await leerEventos(srv, kit, () => new Date(), bogota(2026, 12, 1), bogota(2026, 12, 20));
    expect(r.lectura.valor).toHaveLength(3);
    expect(r.lectura.fallo).toBe("mala: HTTP 400");
  });
});

describe("sello de la cabecera", () => {
  const alDia = bogota(2026, 12, 9, 10, 0);
  test("dentro de la vara: al dia hh:mm; fuera de la vara: sin dato desde hh:mm en rojo", () => {
    expect(selloCabecera({ valor: [], alDia }, 300_000, bogota(2026, 12, 9, 10, 4), kit)).toEqual({ texto: "al día 10:00", rojo: false });
    expect(selloCabecera({ valor: [], alDia }, 300_000, bogota(2026, 12, 9, 10, 5), kit)).toEqual({ texto: "al día 10:00", rojo: false });
    expect(selloCabecera({ valor: [], alDia }, 300_000, bogota(2026, 12, 9, 10, 6), kit)).toEqual({ texto: "sin dato desde 10:00", rojo: true });
    expect(fresca(undefined, 1, new Date())).toBe(false);
  });
  test("sin lectura ni motivo: sin lectura; con motivo: recorta a 38", () => {
    expect(selloCabecera({}, 1, new Date(), kit)).toEqual({ texto: "sin lectura", rojo: true });
    expect(selloCabecera({ fallo: "é".repeat(60) }, 1, new Date(), kit).texto).toBe(`sin dato · ${"é".repeat(38)}`);
  });
});

describe("tareas", () => {
  test("mapea prioridad, dia, hora, frente y estado como el original", () => {
    const t = aTareaDia(
      { id: "1", content: "X", priority: 4, project_id: "p", due: { datetime: "2026-12-09T09:30:00" }, labels: ["a"], section_id: "s" },
      { p: "Frente" }, { s: "En curso" },
    );
    expect(t).toEqual({ id: "1", contenido: "X", prioridad: 1, dia: "2026-12-09", hora: "09:30", frente: "Frente", frenteId: "p", etiquetas: ["a"], estado: "En curso" });
    expect(aTareaDia({ id: "2", content: "Y" }, {}, {})).toEqual({ id: "2", contenido: "Y", prioridad: 4, dia: null, hora: null, frente: null, frenteId: null, etiquetas: [], estado: null });
    expect(aTareaDia({ id: "3", content: "Z", due: { date: "2026-12-09" }, project_id: "q" }, {}, {})).toMatchObject({ dia: "2026-12-09", hora: null, frente: null, frenteId: "q" });
  });

  test("sin token: fallo y nada de lista vacia; con datos: alDia", async () => {
    expect(await leerTareas(servicio(), () => new Date())).toEqual({ fallo: "sin TODOIST_API_TOKEN" });
    const ahora = new Date();
    const srv = servicio({ tareas: async () => ({ valor: [{ id: "1", content: "X" }], proyectos: {}, secciones: {}, fallo: null }) });
    const l = await leerTareas(srv, () => ahora);
    expect(l.valor).toHaveLength(1);
    expect(l.alDia).toBe(ahora);
  });

  test("las hechas de hoy piden desde el inicio del dia y filtran lo que no es texto", async () => {
    let pedido: string[] = [];
    const ahora = bogota(2026, 12, 9, 15, 30);
    const srv = servicio({
      completadas: async (d, h) => {
        pedido = [d, h];
        return { valor: [{ content: "A", task_id: "t1", project_id: "p" }, { content: "B", id: "t2" }, { content: "C" }, { content: 5 }, { task_id: "x" }], fallo: null };
      },
    });
    const l = await leerCompletadas(srv, kit, () => ahora);
    expect(pedido).toEqual(["2026-12-09T05:00:00Z", "2026-12-10T05:00:00Z"]);
    expect(l.valor!.map((t) => [t.id, t.contenido, t.frenteId, t.prioridad, t.dia])).toEqual([
      ["t1", "A", "p", 4, "2026-12-09"], ["t2", "B", null, 4, "2026-12-09"], ["C", "C", null, 4, "2026-12-09"],
    ]);
    expect(await leerCompletadas(servicio(), kit, () => ahora)).toEqual({ fallo: "sin token" });
  });

  test("cerrar devuelve el motivo y convierte una excepcion en motivo", async () => {
    expect(await cerrarTarea(servicio(), "1")).toBeNull();
    expect(await cerrarTarea(servicio({ cerrarTarea: async () => "HTTP 500" }), "1")).toBe("HTTP 500");
    expect(await cerrarTarea(servicio({ cerrarTarea: async () => { throw new Error("x"); } }), "1")).toContain("x");
  });
});

describe("archivos de Calendario Z", () => {
  const dia = bogota(2026, 12, 9);
  const con = (a: Partial<ArchivoSfcal>) => servicio({ archivo: async () => ({ ruta: "~/.sfcal/habitos.json", estado: "ok", texto: "{}", mtimeMs: 1_000, ...a }) });

  test("habitos: ausente, ilegible, sin marcas del dia (un dato) y con marcas", async () => {
    expect(await leerHabitos(servicio(), kit, () => new Date(), dia)).toEqual({ fallo: "sin %APPDATA%\\calendario-z\\habitos.json" });
    expect(await leerHabitos(con({ estado: "ilegible", texto: null }), kit, () => new Date(), dia)).toEqual({ fallo: "habitos.json ilegible" });
    expect(await leerHabitos(con({ texto: "{no" }), kit, () => new Date(), dia)).toEqual({ fallo: "habitos.json ilegible" });
    const ahora = new Date();
    const vacio = await leerHabitos(con({ texto: '{"marcas":{"2026-12-08":{"cierre":"hecho"}}}' }), kit, () => ahora, dia);
    expect(vacio.valor).toEqual({ marcas: {}, escritoEn: new Date(1000) });
    expect(vacio.alDia).toBe(ahora);
    const hoy = await leerHabitos(con({ texto: '{"marcas":{"2026-12-09":{"cierre":"hecho","entrenar":"fallado"}}}' }), kit, () => ahora, dia);
    expect(hoy.valor!.marcas).toEqual({ cierre: "hecho", entrenar: "fallado" });
  });

  test("filtro: sin archivo o roto es sin filtro, nunca un filtro que oculta todo", async () => {
    expect((await leerFiltro(servicio())).filtro.horizonte).toBe("todas");
    expect((await leerFiltro(con({ texto: "{" }))).filtro.frentes.size).toBe(0);
    const f = await leerFiltro(con({ texto: '{"frentes":["a"],"prioridades":[1],"etiquetas":[],"horizonte":"hoy"}' }));
    expect([...f.filtro.frentes, f.filtro.horizonte, f.mtimeMs]).toEqual(["a", "hoy", 1000]);
  });
});

describe("ventana", () => {
  test("cubre la rejilla del mes y la semana en curso, desde el dia anterior, 50 dias", () => {
    const [d, h] = ventana(kit, bogota(2026, 12, 9));
    expect(kit.componentes(d)).toMatchObject({ year: 2026, month: 11, day: 29 });
    expect(h.getTime() - d.getTime()).toBe(50 * 86_400_000);
    const [d2] = ventana(kit, bogota(2026, 8, 31));
    expect(kit.componentes(d2)).toMatchObject({ year: 2026, month: 7, day: 26 });
  });
});

describe("ciclo", () => {
  function armar(srv: Servicio, ahora = () => new Date(2026, 11, 9, 10, 0, 0)) {
    const tareas: { f: () => void; ms: number; cancelada: boolean }[] = [];
    let cambios = 0;
    let volver: (() => void) | undefined;
    const ciclo = crearCiclo({
      servicio: srv, kit, ahora,
      programar: (f, ms) => { const t = { f, ms, cancelada: false }; tareas.push(t); return () => { t.cancelada = true; }; },
      alVolver: (cb) => { volver = cb; return () => { volver = undefined; }; },
      alCambiar: () => { cambios++; },
    });
    return { ciclo, tareas, cambios: () => cambios, volver: () => volver?.() };
  }
  const vaciar = () => new Promise((r) => setTimeout(r, 0));

  test("enciende una vez con los periodos del original y lee todo; sin fuentes todo dice sin lectura", async () => {
    const srv = servicio();
    const { ciclo, tareas } = armar(srv);
    ciclo.encender();
    ciclo.encender();
    await vaciar();
    expect(tareas.map((t) => t.ms)).toEqual([180_000, 120_000, 15_000]);
    const e = ciclo.estado();
    expect(e.eventos).toEqual({ fallo: "sin token de Calendario Z en %APPDATA%\\calendario-z" });
    expect(e.tareas).toEqual({ fallo: "sin TODOIST_API_TOKEN" });
    expect(e.habitos.fallo).toBe("sin %APPDATA%\\calendario-z\\habitos.json");
    expect(e.eventos.valor).toBeUndefined();
    expect(srv.llamadas.filter((l) => l === "calendario")).toHaveLength(1);
    ciclo.apagar();
    expect(tareas.every((t) => t.cancelada)).toBe(true);
  });

  test("un fallo no borra la ultima lectura buena: conserva valor y hora y anota el motivo", async () => {
    let falla = false;
    let reloj = new Date(2026, 11, 9, 10, 0, 0);
    const srv = servicio({
      calendario: async () => (falla ? { valor: null, calendarios: [], fallo: "sin conexion" } : crudoCalendario()),
      tareas: async () => (falla ? { ...sinTareas, fallo: "HTTP 503" } : { valor: [{ id: "1", content: "X" }], proyectos: {}, secciones: {}, fallo: null }),
    });
    const { ciclo } = armar(srv, () => reloj);
    await ciclo.refrescarTodo();
    const horaBuena = ciclo.estado().eventos.alDia;
    expect(ciclo.estado().eventos.valor).toHaveLength(3);
    falla = true;
    reloj = new Date(2026, 11, 9, 10, 20, 0);
    await ciclo.refrescarTodo();
    const e = ciclo.estado();
    expect(e.eventos.valor).toHaveLength(3);
    expect(e.eventos.alDia).toBe(horaBuena);
    expect(e.eventos.fallo).toBe("sin conexion");
    expect(e.tareas.valor).toHaveLength(1);
    expect(e.tareas.fallo).toBe("HTTP 503");
    expect(selloCabecera(e.eventos, 300_000, reloj, kit).rojo).toBe(true);
    expect(e.calendarios).toHaveLength(1);
  });

  test("no solapa lecturas de la misma fuente y avisa solo cuando el contenido cambia", async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => { soltar = r; });
    let peticiones = 0;
    const srv = servicio({ calendario: async () => { peticiones++; await espera; return crudoCalendario(); } });
    const { ciclo, cambios } = armar(srv);
    const a = ciclo.refrescarCalendario();
    const b = ciclo.refrescarCalendario();
    soltar();
    await Promise.all([a, b]);
    expect(peticiones).toBe(1);
    expect(cambios()).toBe(1);
    await ciclo.refrescarCalendario();
    expect(peticiones).toBe(2);
    expect(cambios()).toBe(1);
  });

  test("pedir una lectura que ya va en vuelo espera a que termine y deja el dato puesto", async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => { soltar = r; });
    const srv = servicio({ calendario: async () => { await espera; return crudoCalendario(); } });
    const { ciclo } = armar(srv);
    void ciclo.refrescarCalendario();
    const segunda = ciclo.refrescarCalendario();
    soltar();
    await segunda;
    expect(ciclo.estado().eventos.valor).toHaveLength(3);
  });

  test("habitos y filtro solo se releen si cambio la fecha de modificacion; volver a la ventana lo fuerza", async () => {
    let mtime = 1000;
    let lecturas = 0;
    const srv = servicio({
      archivo: async (n) => { lecturas++; return { ruta: "r", estado: "ok", texto: n === "habitos" ? '{"marcas":{"2026-12-09":{"cierre":"hecho"}}}' : '{"frentes":["a"],"prioridades":[],"etiquetas":[],"horizonte":"hoy"}', mtimeMs: mtime }; },
    });
    const { ciclo, volver } = armar(srv);
    await ciclo.refrescarHabitos();
    expect(ciclo.estado().habitos.valor!.marcas).toEqual({ cierre: "hecho" });
    expect(ciclo.estado().filtro.horizonte).toBe("hoy");
    const tras1 = lecturas;
    await ciclo.refrescarHabitos();
    expect(lecturas - tras1).toBe(2);
    mtime = 2000;
    await ciclo.refrescarHabitos();
    expect(lecturas - tras1).toBe(2 + 4);
    ciclo.encender();
    volver();
    await vaciar();
  });

  test("la huella ignora la hora de lectura", () => {
    const a = estadoVacio();
    const b = estadoVacio();
    a.tareas = { valor: [], alDia: new Date(1) };
    b.tareas = { valor: [], alDia: new Date(999) };
    expect(huella(a)).toBe(huella(b));
    b.tareas = { valor: [], fallo: "x" };
    expect(huella(a)).not.toBe(huella(b));
  });
});
