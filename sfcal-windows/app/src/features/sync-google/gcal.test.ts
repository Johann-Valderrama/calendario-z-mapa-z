import { describe, expect, it } from "vitest";
import { fechasEjemplo, ZONA_EJEMPLO } from "../app/pruebas";
import type { CalEvent } from "../modelo";
import { aCalendarInfo, ordenCalendarios, seMuestra } from "./calendarios";
import { ClienteGCal, encId } from "./cliente";
import { describir, SFError } from "./errores";
import { aplicarDelta, decodificarEvento, decodificarListaCalendarios, decodificarPagina, toCalEvent, type GEvent } from "./gcal";

const Z = ZONA_EJEMPLO;

function gevent(id: string, o: { summary?: string; cancelled?: boolean; startISO?: string } = {}): GEvent {
  return {
    id, status: o.cancelled ? "cancelled" : "confirmed", summary: o.summary ?? id,
    start: { dateTime: o.startISO ?? "2026-08-15T09:00:00Z" }, end: { dateTime: "2026-08-15T10:00:00Z" },
  };
}
function calEvent(id: string, summary = "x"): CalEvent {
  const inicio = new Date("2026-08-15T12:00:00Z");
  return { id, calendarId: "cal1", accountId: "personal", summary, start: inicio, end: new Date(inicio.getTime() + 3600_000), isAllDay: false, status: "confirmed", pending: false };
}

describe("SyncMergeTests (C-14.6 a C-14.8)", () => {
  it("testUpsertNewAndExisting", () => {
    const out = aplicarDelta([calEvent("a", "viejo")], [gevent("a", { summary: "nuevo" }), gevent("b")], "cal1", "personal", Z);
    expect(out.length).toBe(2);
    expect(out.find((e) => e.id === "a")?.summary).toBe("nuevo");
    expect(out.find((e) => e.id === "b")).toBeDefined();
  });
  it("testCancelledRemoves", () => {
    const out = aplicarDelta([calEvent("a"), calEvent("b")], [gevent("a", { cancelled: true })], "cal1", "personal", Z);
    expect(out.map((e) => e.id)).toEqual(["b"]);
  });
  it("testCancelledUnknownIdIsNoop", () => {
    const out = aplicarDelta([calEvent("a")], [gevent("zz", { cancelled: true })], "cal1", "personal", Z);
    expect(out.map((e) => e.id)).toEqual(["a"]);
  });
});

describe("GDateTests con toCalEvent (C-14.11, C-14.12)", () => {
  it("testAllDayEventMapsToAllDay", () => {
    const g: GEvent = { id: "x", status: "confirmed", summary: "Objetivo", start: { date: "2026-08-15" }, end: { date: "2026-08-16" } };
    expect(toCalEvent(g, "c", "a", Z)?.isAllDay).toBe(true);
  });
  it("testCancelledMapsToNil", () => {
    expect(toCalEvent({ id: "x", status: "cancelled" }, "c", "a", Z)).toBeNull();
  });
});

describe("toCalEvent (C-7.1 a C-7.6)", () => {
  it("todo el día = medianoche LOCAL y fin exclusivo (C-2.5)", () => {
    const e = toCalEvent({ id: "x", start: { date: "2026-12-07" }, end: { date: "2026-12-08" } }, "c", "a", Z)!;
    const k = fechasEjemplo();
    expect(e.start.getTime()).toBe(k.fecha(2026, 12, 7).getTime());
    expect(e.end.getTime()).toBe(k.fecha(2026, 12, 8).getTime());
  });
  it("valores por defecto, campos opcionales y timeZone ignorado (C-7.5, C-7.6, C-2.6)", () => {
    const e = toCalEvent({ id: "x", start: { dateTime: "2026-12-09T14:00:00-05:00", timeZone: "Europe/Madrid" } }, "c", "a", Z)!;
    expect(e).toEqual({
      id: "x", calendarId: "c", accountId: "a", summary: "(sin título)", status: "confirmed", isAllDay: false, pending: false,
      start: new Date("2026-12-09T19:00:00Z"), end: new Date("2026-12-09T20:00:00Z"),
    });
    const c = toCalEvent({
      id: "y", etag: '"9"', status: "tentative", summary: "S", description: "D", location: "L", recurringEventId: "r",
      updated: "2026-12-01T10:00:00.123Z", start: { dateTime: "2026-12-09T14:00:00Z" }, end: { dateTime: "2026-12-09T13:00:00Z" },
    }, "c", "a", Z)!;
    expect(c.end.getTime()).toBe(c.start.getTime());
    expect([c.notes, c.location, c.etag, c.recurringEventId, c.status, c.updated?.toISOString()]).toEqual(["D", "L", '"9"', "r", "tentative", "2026-12-01T10:00:00.123Z"]);
  });
  it("inicio que no parsea = descartado; un dateTime roto NO cae al date (C-7.3, C-2.2)", () => {
    expect(toCalEvent({ id: "x", start: { dateTime: "2026-12-09T14:00:00" } }, "c", "a", Z)).toBeNull();
    expect(toCalEvent({ id: "x", start: { dateTime: "mañana", date: "2026-12-09" } }, "c", "a", Z)).toBeNull();
    expect(toCalEvent({ id: "x" }, "c", "a", Z)).toBeNull();
    const e = toCalEvent({ id: "x", start: { dateTime: "2026-12-09T14:00:00Z" }, end: { dateTime: "roto" } }, "c", "a", Z)!;
    expect(e.end.toISOString()).toBe("2026-12-09T15:00:00.000Z");
  });
});

describe("SyncMerge, el resto de C-7", () => {
  it("un inicio que no parsea deja la versión anterior; en duplicados gana el último; orden por start e id (C-7.7 a C-7.9)", () => {
    const a1 = calEvent("a", "primero"), a2 = calEvent("a", "segundo");
    const out = aplicarDelta([a1, a2, calEvent("c")], [{ id: "c", start: { dateTime: "roto" } }, gevent("b", { startISO: "2026-08-15T12:00:00Z" })], "cal1", "personal", Z);
    expect(out.map((e) => [e.id, e.summary])).toEqual([["a", "segundo"], ["b", "b"], ["c", "x"]]);
  });
  it("el delta pisa un evento pending (C-7.10)", () => {
    const p = { ...calEvent("a", "optimista"), pending: true };
    const [e] = aplicarDelta([p], [gevent("a", { summary: "servidor" })], "cal1", "personal", Z);
    expect([e.summary, e.pending]).toEqual(["servidor", false]);
  });
});

describe("calendarios (C-8.4 a C-8.7)", () => {
  it("nombre mostrado, valores por defecto y filtro", () => {
    expect(aCalendarInfo({ id: "p@x", summary: "p@x", primary: true }, "personal").summary).toBe("Personal");
    expect(aCalendarInfo({ id: "t@x", summary: "t@x", primary: true }, "trabajo").summary).toBe("Principal");
    expect(aCalendarInfo({ id: "g", summary: "Gym", summaryOverride: "Gimnasio" }, "personal").summary).toBe("Gimnasio");
    expect(aCalendarInfo({ id: "solo-id" }, "personal")).toEqual({
      id: "solo-id", accountId: "personal", summary: "solo-id", bgColorHex: "#8C27F1", fgColorHex: "#ffffff", accessRole: "reader", isPrimary: false,
    });
    expect(seMuestra({ id: "a", hidden: true })).toBe(false);
    expect(seMuestra({ id: "a", summary: "Tareas · Todoist" })).toBe(false);
    expect(seMuestra({ id: "a", summary: "Tareas · todoist" })).toBe(true);
    expect(seMuestra({ id: "a" })).toBe(true);
  });
  it("orden: cuenta, primarios primero, nombre sin mayúsculas", () => {
    const c = (id: string, accountId: string, summary: string, isPrimary = false) => aCalendarInfo({ id, summary, primary: isPrimary }, accountId);
    const l = [c("1", "trabajo", "zeta"), c("2", "personal", "beta"), c("3", "personal", "Alfa"), c("4", "personal", "x", true), c("5", "Beta", "q"), c("6", "personal", "árbol")];
    expect(l.sort(ordenCalendarios).map((x) => `${x.accountId}/${x.summary}`)).toEqual([
      "Beta/q", "personal/Personal", "personal/Alfa", "personal/árbol", "personal/beta", "trabajo/zeta",
    ]);
  });
});

describe("decodificar como JSONDecoder", () => {
  it("un evento sin id o con un campo del tipo equivocado rompe la página entera", () => {
    expect(() => decodificarPagina({ items: [{ summary: "sin id" }] })).toThrow(/items\[0\]\.id/);
    expect(() => decodificarPagina({ items: [{ id: "a", summary: 5 }] })).toThrow(/summary/);
    expect(() => decodificarListaCalendarios({ items: [{ id: "a", primary: "sí" }] })).toThrow(/primary/);
    expect(decodificarPagina({})).toEqual({});
    expect(decodificarListaCalendarios({})).toEqual([]);
    expect(decodificarEvento({ id: "a", summary: null, extendedProperties: { private: { sfcalTask: "t1" } }, otro: 1 }))
      .toEqual({ id: "a", extendedProperties: { private: { sfcalTask: "t1" } } });
  });
});

describe("cliente (C-6.3, C-6.5, C-1.10)", () => {
  it("ids en la ruta: solo letras, dígitos y . - _", () => {
    expect(encId("es.co#holiday@group.v.calendar.google.com")).toBe("es.co%23holiday%40group.v.calendar.google.com");
    expect(encId("a b/ñ")).toBe("a%20b%2F%C3%B1");
  });
  it("410 = gone, otro fuera de 2xx = HTTP c: 300 caracteres; errores del transporte", async () => {
    const respuestas: { estado: number; cuerpo: string }[] = [{ estado: 410, cuerpo: "{}" }, { estado: 429, cuerpo: "é".repeat(400) }];
    const c = new ClienteGCal("personal", async () => respuestas.shift()!);
    await expect(c.calendarList()).rejects.toMatchObject({ tipo: "gone", descripcion: "syncToken expirado (410)" });
    const e = await c.calendarList().catch((x: unknown) => x);
    expect(describir(e)).toBe(`HTTP 429: ${"é".repeat(300)}`);
    const auth = new ClienteGCal("personal", async () => { throw { tipo: "auth", mensaje: "refresh personal fallo (HTTP 400): x" }; });
    expect(describir(await auth.calendarList().catch((x: unknown) => x))).toBe("auth: refresh personal fallo (HTTP 400): x");
    const sin = new ClienteGCal("otra", async () => { throw { tipo: "sin-token", mensaje: "otra" }; });
    expect(describir(await sin.calendarList().catch((x: unknown) => x))).toBe("sin token para otra");
    const red = new ClienteGCal("otra", async () => { throw { tipo: "red", mensaje: "error sending request" }; });
    expect(describir(await red.calendarList().catch((x: unknown) => x))).toBe("error sending request");
    expect(SFError.noToken("l").toString()).toBe("sin token para l");
  });
});
