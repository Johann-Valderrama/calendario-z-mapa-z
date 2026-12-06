import { describe, expect, it } from "vitest";
import type { CalEvent, CalendarInfo } from "../modelo";
import { buscarConfirmado, rfc3339Utc, salidaSyncOnce, tamanoSnapshot, vistaDeSnapshot } from "./logica";

const cal = (id: string, summary: string, accountId = "personal"): CalendarInfo => ({
  id, accountId, summary, bgColorHex: "#000", fgColorHex: "#fff", accessRole: "owner", isPrimary: false,
});
const ev = (id: string, summary: string, pending = false): CalEvent => ({
  id, calendarId: "c", accountId: "personal", summary, start: new Date(0), end: new Date(3600_000), isAllDay: false, status: "confirmed", pending,
});

describe("vistas de --snapshot (C-12.7, C-12.12)", () => {
  it("cada nombre y el resto cae en semana", () => {
    expect(vistaDeSnapshot("day").modo).toBe("day");
    expect(vistaDeSnapshot("4day").modo).toBe("fourDay");
    expect(vistaDeSnapshot("flujo").modo).toBe("kanban");
    expect(vistaDeSnapshot("kanban").modo).toBe("kanban");
    expect(vistaDeSnapshot("rtask")).toEqual({ modo: "week", composerTarea: true });
    expect(vistaDeSnapshot("loquesea")).toEqual({ modo: "week", composerTarea: false });
    expect(vistaDeSnapshot("fourDay").modo).toBe("week");
  });
  it("tamaño: 1000 de alto solo en Mes", () => {
    expect(tamanoSnapshot("month")).toEqual({ ancho: 1600, alto: 1000 });
    expect(tamanoSnapshot("week")).toEqual({ ancho: 1600, alto: 1120 });
    expect(tamanoSnapshot("year")).toEqual({ ancho: 1600, alto: 1120 });
  });
});

describe("salida de --sync-once (C-12.3, C-12.4)", () => {
  const cals = [cal("a", "Personal"), cal("b", "Trabajo", "trabajo")];
  const eventos = { a: [ev("1", "x"), ev("2", "y")], b: [ev("3", "z")] };
  it("conteos y una línea por calendario, código 0", () => {
    expect(salidaSyncOnce(cals, eventos, { estado: "ok", fecha: new Date(0) })).toEqual({
      lineas: ["calendars=2 events=3", "  Personal [personal] → 2 eventos", "  Trabajo [trabajo] → 1 eventos"],
      codigo: 0,
    });
  });
  it("con la salud en error agrega errors: con ' | ' y sale 1", () => {
    const r = salidaSyncOnce(cals, eventos, { estado: "error", mensaje: "Personal: HTTP 500 · Trabajo: HTTP 403" });
    expect(r.codigo).toBe(1);
    expect(r.lineas[r.lineas.length - 1]).toBe("errors: Personal: HTTP 500 | Trabajo: HTTP 403");
  });
  it("sin calendarios: 0 y 0", () => {
    expect(salidaSyncOnce([], {}, { estado: "syncing" })).toEqual({ lineas: ["calendars=0 events=0"], codigo: 0 });
  });
});

describe("--roundtrip (C-12.17)", () => {
  it("RFC 3339 en UTC sin fracción", () => {
    expect(rfc3339Utc(new Date("2026-12-09T13:30:00.000Z"))).toBe("2026-12-09T13:30:00Z");
  });
  it("busca el primero con ese título, sin pending y sin tmp-", () => {
    const t = "Calendario Z round-trip ✓";
    expect(buscarConfirmado({ c: [ev("tmp-1", t, true), ev("tmp-2", t), ev("x", t, true)] }, t)).toBeNull();
    expect(buscarConfirmado({ c: [ev("tmp-1", t, true), ev("viejo", t), ev("nuevo", t)] }, t)?.id).toBe("viejo");
  });
});
