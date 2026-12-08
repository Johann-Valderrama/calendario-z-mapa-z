import { afterEach, describe, expect, test, vi } from "vitest";
import { DISTANT_PAST_2001, a2001 } from "../modelo";
import { crearProveedorOptimista, crearRemotoLocal, type OperacionRemota } from "./escrituras";
import { fijarReloj } from "./reloj";
import { Tienda } from "./tienda";
import { AHORA_EJEMPLO, almacenMemoria, appDePrueba, cacheDelFixture, fechasEjemplo } from "./pruebas";

afterEach(() => {
  fijarReloj(null);
  vi.useRealTimers();
});

const kit = fechasEjemplo();
const PERSONAL = "personal@ejemplo.test";
const TRABAJO = "trabajo@ejemplo.test";
const GIMNASIO = "gimnasio-ficticio@group.calendar.google.com";
const h = (d: number, hh: number, mm = 0) => kit.fecha(2026, 12, d, hh, mm);

describe("tienda: carga y lectura (C-3.13, C-3.14, C-9)", () => {
  test("carga el fixture de ejemplo: 5 calendarios y 40 eventos", async () => {
    const app = await appDePrueba();
    expect(app.tienda.carga).toBe("cargada");
    expect(app.tienda.calendars).toHaveLength(5);
    expect(app.tienda.totalEventos()).toBe(40);
    expect(app.tienda.accounts.map((a) => a.id)).toEqual(["personal", "trabajo"]);
    expect(app.tienda.health).toEqual({ estado: "ok", fecha: app.tienda.lastSyncAt });
  });

  test("caché rota o ausente: arranca sin caché y sin sync previo", async () => {
    for (const cache of [new Error("cache/state.json roto: falta pending"), null]) {
      const app = await appDePrueba(almacenMemoria({ cache }));
      expect(app.tienda.carga).toBe(cache ? "cache-rota" : "sin-cache");
      expect(app.tienda.calendars).toHaveLength(0);
      expect(app.tienda.health).toEqual({ estado: "syncing" });
      if (cache) expect(app.tienda.errorCarga).toMatch(/falta pending/);
    }
  });

  test("savedAt = distantPast no fija lastSyncAt", async () => {
    const c = cacheDelFixture();
    c.savedAt = new Date((DISTANT_PAST_2001 + 978_307_200) * 1000);
    expect(a2001(c.savedAt)).toBe(DISTANT_PAST_2001);
    const app = await appDePrueba(almacenMemoria({ cache: c }));
    expect(app.tienda.lastSyncAt).toBeNull();
    expect(app.tienda.health.estado).toBe("syncing");
  });

  test("events(on:) sin Objetivo, ordenados por inicio e id; objetivos del día", async () => {
    const app = await appDePrueba();
    const dia = app.tienda.events(h(9, 0));
    expect(dia.length).toBeGreaterThan(5);
    expect(dia.some((e) => e.calendarId.startsWith("objetivo"))).toBe(false);
    for (let i = 1; i < dia.length; i++) expect(dia[i - 1].start.getTime()).toBeLessThanOrEqual(dia[i].start.getTime());
    expect(dia.map((e) => e.summary)).toContain("Propuesta en vuelo");
    expect(app.tienda.events(h(9, 0), true).length).toBe(dia.length + 2);
    const hitos = app.tienda.objetivos(h(9, 0));
    expect(hitos.map((x) => [x.nivel, x.evento.summary])).toEqual(
      expect.arrayContaining([["SEMANA", "Preparar el taller de productividad"], ["SEMANA", "Lanzar beta"]]),
    );
  });

  test("calendario por defecto (C-9.6) y toggleCalendar persiste (C-3.15)", async () => {
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    expect(app.tienda.defaultWritableCalendar()?.id).toBe(PERSONAL);
    await app.preferencias.cambiar({ defaultCalendar: GIMNASIO });
    expect(app.tienda.defaultWritableCalendar()?.id).toBe(GIMNASIO);
    await app.preferencias.cambiar({ defaultCalendar: "es.co#holiday@group.v.calendar.google.com" });
    expect(app.tienda.defaultWritableCalendar()?.id).toBe(PERSONAL);
    app.tienda.toggleCalendar(GIMNASIO);
    await app.tienda.persistir();
    expect(app.tienda.visibleCalendars()).toHaveLength(4);
    expect(almacen.guardadas[almacen.guardadas.length - 1]?.hiddenCalendarIds).toEqual([GIMNASIO]);
  });

  test("ventana de sync con el reloj fijo (C-2.15)", async () => {
    const app = await appDePrueba();
    expect(app.tienda.windowFrom.getTime()).toBe(kit.addDays(kit.fecha(2026, 12, 9), -90).getTime());
    expect(app.tienda.windowTo.getTime()).toBe(kit.addDays(kit.fecha(2026, 12, 9), 400).getTime());
  });

  test("banner de 5 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const t = new Tienda(almacenMemoria(), kit);
    t.showBanner("uno");
    vi.advanceTimersByTime(4000);
    t.showBanner("dos");
    vi.advanceTimersByTime(4000);
    expect(t.banner).toBe("dos");
    vi.advanceTimersByTime(1000);
    expect(t.banner).toBeNull();
  });
});

describe("proveedor falso local (C-10 sobre la caché)", () => {
  test("crear: borrador tmp- pendiente al instante, luego el real; persiste y recuerda el calendario", async () => {
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    const p = app.escrituras.crearEvento({ calendarId: GIMNASIO, title: "", start: h(9, 18), end: h(9, 19), isAllDay: false, description: "", location: "Parque" });
    const borrador = app.tienda.events(h(9, 0)).find((e) => e.id.startsWith("tmp-") && e.calendarId === GIMNASIO);
    expect(borrador).toMatchObject({ summary: "(sin título)", pending: true, status: "confirmed", location: "Parque" });
    expect(borrador?.notes).toBeUndefined();
    await p;
    const dia = app.tienda.events(h(9, 0)).filter((e) => e.calendarId === GIMNASIO);
    expect(dia.some((e) => e.id === borrador?.id)).toBe(false);
    const real = dia.find((e) => e.id.startsWith("local-"));
    expect(real).toMatchObject({ summary: "(sin título)", pending: false, location: "Parque" });
    expect(real?.updated?.getTime()).toBe(new Date(AHORA_EJEMPLO).getTime());
    expect(app.tienda.totalEventos()).toBe(41);
    expect(app.preferencias.actual.defaultCalendar).toBe(GIMNASIO);
    const guardado = almacen.guardadas[almacen.guardadas.length - 1];
    expect(Object.values(guardado?.events ?? {}).flat()).toHaveLength(41);
  });

  test("crear en un calendario que no existe no hace nada (C-10.3)", async () => {
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    await app.escrituras.crearEvento({ calendarId: "no-existe", title: "x", start: h(9, 18), end: h(9, 19), isAllDay: false });
    expect(app.tienda.totalEventos()).toBe(40);
    expect(almacen.guardadas).toHaveLength(0);
  });

  test("mover: pendiente al instante y confirmado después; un pendiente no se mueve (C-10.8 a C-10.10)", async () => {
    const app = await appDePrueba();
    const ev = app.tienda.events(h(9, 0)).find((e) => e.summary === "1:1 con Laura")!;
    const p = app.escrituras.moverEvento(ev, h(10, 12), h(10, 12, 45));
    expect(app.tienda.event(ev.id)).toMatchObject({ pending: true });
    await p;
    const movido = app.tienda.event(ev.id)!;
    expect(movido.pending).toBe(false);
    expect(movido.start.getTime()).toBe(h(10, 12).getTime());
    const pendiente = app.tienda.event("tmp-ejemplo-pendiente")!;
    await app.escrituras.moverEvento(pendiente, h(10, 8), h(10, 9));
    expect(app.tienda.event("tmp-ejemplo-pendiente")?.start.getTime()).toBe(pendiente.start.getTime());
  });

  test("editar: título, descripción vacía la quita, lugar, y cambio de calendario (C-10.12 a C-10.14)", async () => {
    const app = await appDePrueba();
    const ev = app.tienda.events(h(9, 0)).find((e) => e.summary === "Revisión de sprint")!;
    expect(ev.notes).toBe("Demo del tablero");
    await app.escrituras.actualizarEvento(ev, { title: "Revisión", start: ev.start, end: ev.end, calendarId: PERSONAL, description: "", location: "Sala 1" });
    const e = app.tienda.event(ev.id)!;
    expect(e).toMatchObject({ summary: "Revisión", calendarId: PERSONAL, location: "Sala 1", pending: false });
    expect(e.notes).toBeUndefined();
    expect(app.tienda.eventsByCalendar[TRABAJO].some((x) => x.id === ev.id)).toBe(false);
    await app.escrituras.actualizarEvento(e, { title: "Revisión 2", start: e.start, end: e.end, calendarId: PERSONAL });
    expect(app.tienda.event(ev.id)).toMatchObject({ summary: "Revisión 2", location: "Sala 1" });
  });

  test("borrar: desaparece y banner '\"<título>\" eliminado' (C-10.17)", async () => {
    const app = await appDePrueba();
    const ev = app.tienda.events(h(9, 0)).find((e) => e.summary === "Bloque de foco")!;
    await app.escrituras.borrarEvento(ev);
    expect(app.tienda.event(ev.id)).toBeNull();
    expect(app.tienda.banner).toBe('"Bloque de foco" eliminado');
    expect(app.tienda.totalEventos()).toBe(39);
  });

  test("un pendiente se puede borrar; moverlo o editarlo avisa en vez de callar", async () => {
    const app = await appDePrueba();
    const t = app.tienda;
    const pendiente = t.event("tmp-ejemplo-pendiente")!;
    await app.escrituras.moverEvento(pendiente, h(10, 8), h(10, 9));
    expect(t.banner).toMatch(/aún no se confirma en Google; podrás moverlo/);
    await app.escrituras.actualizarEvento(pendiente, { title: "x", start: pendiente.start, end: pendiente.end, calendarId: pendiente.calendarId });
    expect(t.banner).toMatch(/podrás editarlo/);
    await app.escrituras.borrarEvento(pendiente);
    expect(t.event("tmp-ejemplo-pendiente")).toBeNull();
    expect(t.banner).toBe(`"${pendiente.summary}" eliminado`);
  });

  test("un pendiente con id propio se borra aunque Google no responda, y vuelve si Google lo rechaza", async () => {
    let fallo: [OperacionRemota, string] | null = ["insertar", "sin conexión"];
    const app = await appDePrueba();
    const t = app.tienda;
    const base = crearRemotoLocal(t, { fallar: (op) => (fallo && op === fallo[0] ? fallo[1] : null) });
    const remoto = { ...base, clasificar: (e: unknown) => (String(e).includes("403") ? "rechazado" as const : String(e).includes("404") ? "no-existe" as const : "incierto" as const) };
    app.ponerEscrituras(crearProveedorOptimista(t, remoto));
    await app.escrituras.conResultado!.crearEvento({ id: "sfcodontologo", calendarId: PERSONAL, title: "Odontólogo", start: h(14, 9), end: h(14, 10), isAllDay: false });
    expect(t.event("sfcodontologo")).toMatchObject({ pending: true });

    fallo = ["borrar", "HTTP 403: sin permiso"];
    await app.escrituras.borrarEvento(t.event("sfcodontologo")!);
    expect(t.event("sfcodontologo")).toMatchObject({ pending: true });
    expect(t.banner).toBe('Google rechazó eliminar "Odontólogo": HTTP 403: sin permiso');

    fallo = ["borrar", "sin conexión"];
    await app.escrituras.borrarEvento(t.event("sfcodontologo")!);
    expect(t.event("sfcodontologo")).toBeNull();
    expect(t.banner).toBe('"Odontólogo" eliminado');
  });

  test("si 'Google' rechaza, cada operación vuelve atrás con su banner", async () => {
    let falla: OperacionRemota | null = null;
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    const t = app.tienda;
    const remoto = crearRemotoLocal(t, { fallar: (op) => (op === falla ? "HTTP 403: sin permiso" : null) });
    app.ponerEscrituras(crearProveedorOptimista(t, remoto, { alTerminar: () => t.persistir() }));
    const ev = () => t.events(h(9, 0)).find((e) => e.summary === "1:1 con Laura")!;
    const original = ev();

    falla = "insertar";
    await app.escrituras.crearEvento({ calendarId: PERSONAL, title: "Nuevo", start: h(9, 18), end: h(9, 19), isAllDay: false });
    expect(t.totalEventos()).toBe(40);
    expect(t.banner).toBe('No se pudo crear "Nuevo": HTTP 403: sin permiso');

    falla = "parchar";
    await app.escrituras.moverEvento(original, h(10, 12), h(10, 13));
    expect(ev()).toEqual(original);
    expect(t.banner).toBe('Google rechazó mover "1:1 con Laura": HTTP 403: sin permiso');

    falla = "moverCalendario";
    await app.escrituras.actualizarEvento(original, { title: "Otro", start: original.start, end: original.end, calendarId: PERSONAL });
    expect(t.event(original.id)).toEqual(original);
    expect(t.eventsByCalendar[PERSONAL].some((x) => x.id === original.id)).toBe(false);
    expect(t.banner).toBe('Google rechazó el cambio en "Otro": HTTP 403: sin permiso');

    falla = "borrar";
    await app.escrituras.borrarEvento(original);
    expect(t.event(original.id)).toEqual(original);
    expect(t.banner).toBe('Google rechazó eliminar "1:1 con Laura": HTTP 403: sin permiso');
    expect(t.totalEventos()).toBe(40);
  });

  test("si guardar la caché falla, se traga el error (C-3.11)", async () => {
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    almacen.falloGuardar = "disco lleno";
    const ev = app.tienda.events(h(9, 0)).find((e) => e.summary === "Bloque de foco")!;
    await expect(app.escrituras.borrarEvento(ev)).resolves.toBeUndefined();
    expect(app.tienda.ultimoErrorGuardar).toBe("disco lleno");
    expect(app.tienda.event(ev.id)).toBeNull();
    almacen.falloGuardar = null;
    await app.tienda.persistir();
    expect(app.tienda.ultimoErrorGuardar).toBeNull();
  });
});

describe("preferencias (C-13) y su vínculo con el estado", () => {
  test("zoom y lateral se guardan al cambiar; prefs rotas = valores por defecto", async () => {
    const almacen = almacenMemoria({ prefs: { dark: false, hourHeight: 0, sidebarVisible: false, todoistVisible: true, taskDurations: {}, defaultCalendar: null, mirrorCalendar: null } });
    const app = await appDePrueba(almacen);
    expect(app.estado.hourHeight).toBe(60);
    expect(app.estado.sidebarVisible).toBe(false);
    app.estado.zoomIn();
    app.estado.toggleSidebar();
    await app.preferencias.cambiar({});
    expect(almacen.prefsGuardadas[almacen.prefsGuardadas.length - 1]).toMatchObject({ hourHeight: 69, sidebarVisible: true, dark: false });

    const rota = await appDePrueba(almacenMemoria({ prefs: new Error("prefs.json no es un objeto JSON válido") }));
    expect(rota.preferencias.actual).toMatchObject({ dark: true, hourHeight: 60, sidebarVisible: true });
    expect(rota.preferencias.errorCarga).toMatch(/no es un objeto/);
  });
});
