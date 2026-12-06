import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearDateKit, type CalEvent } from "../dia";
import { estadoVacio } from "../fuentes-dia";
import type { EventoPuntero, Lienzo } from "../lienzo";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import {
  chipsDeVista, diasDeVista, elegirVistaCalendario, forzarVistaCalendario, gestoControles, margenChip, pintarWidget,
  tareasCalendario, vistaCalendarioElegida, vistaEn, vistaSfcal,
} from ".";

const kit = crearDateKit("America/Bogota");
const ahora = new Date("2026-12-07T15:40:00Z");
const cal: Elemento = { id: "c", type: "shape", role: "widget", x: 100, y: 200, width: 1400, height: 1100, opacity: 1, widget: { tipo: "calendario" } };

function ctxFalso() {
  const textos: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(obj, k) {
      if (k in obj) return obj[k];
      if (k === "fillText") return (s: string) => { textos.push(s); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 10 });
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => {};
    },
    set(obj, k, v) { obj[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, textos };
}

const evento = (id: string, desde: string, hasta: string, extra: Partial<CalEvent> = {}): CalEvent => ({
  id, calendarId: "p", accountId: "a", summary: `evento ${id}`, start: new Date(desde), end: new Date(hasta),
  isAllDay: false, status: "confirmed", pending: false, ...extra,
});

function pintar(eventos: CalEvent[] | undefined, e: Elemento = cal, cuando = ahora) {
  const dia = estadoVacio();
  if (eventos !== undefined) dia.eventos = { valor: eventos, alDia: cuando };
  const { ctx, textos } = ctxFalso();
  pintarWidget(ctx, e, temaClaro, { dia, kit, ahora: cuando });
  return textos;
}

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} rect() {} ellipse() {} moveTo() {} lineTo() {} arcTo() {} closePath() {} };
  }
});
beforeEach(() => { forzarVistaCalendario(null); elegirVistaCalendario("semana"); });

describe("vista del calendario", () => {
  it("por defecto es la semana y lo elegido se recuerda", () => {
    expect(vistaCalendarioElegida()).toBe("semana");
    elegirVistaCalendario("mes");
    expect(vistaCalendarioElegida()).toBe("mes");
  });
  it("--vista fuerza la vista y elegir no la cambia mientras dure (PintorWidget.swift:79-85)", () => {
    forzarVistaCalendario("dia");
    elegirVistaCalendario("mes");
    expect(vistaCalendarioElegida()).toBe("dia");
    forzarVistaCalendario(null);
    expect(vistaCalendarioElegida()).toBe("mes");
  });
  it("cada vista pinta su numero de dias y se nombra como Calendario Z la entiende", () => {
    expect(["mes", "semana", "cuatro", "dia"].map((v) => diasDeVista(v as never, kit, ahora).length)).toEqual([42, 7, 4, 1]);
    expect(["mes", "semana", "cuatro", "dia"].map((v) => vistaSfcal(v as never))).toEqual(["month", "week", "fourDay", "day"]);
  });
});

describe("chips de vista", () => {
  it("cuatro chips a la izquierda del sitio del sello, de 32 de alto (PintorWidget.swift:56-75)", () => {
    const c = chipsDeVista(cal);
    expect(c.map((x) => x.vista)).toEqual(["mes", "semana", "cuatro", "dia"]);
    expect(c.map((x) => x.caja.x)).toEqual([892, 962, 1022, 1082]);
    expect(c.every((x) => x.caja.y === 220 && x.caja.height === 32)).toBe(true);
    expect(chipsDeVista({ ...cal, widget: { tipo: "tareas" } })).toEqual([]);
  });
  it("el blanco crece hasta el objetivo tactil sin bajar del margen original", () => {
    expect(margenChip(0, 1)).toBe(3);
    expect(margenChip(44, 0.5)).toBe(28);
    expect(vistaEn(cal, { x: 890, y: 230 })).toBe("mes");
    expect(vistaEn(cal, { x: 880, y: 230 })).toBeNull();
    expect(vistaEn(cal, { x: 880, y: 230 }, margenChip(44, 0.5))).toBe("mes");
  });
  it("pulsar un chip cambia la vista y se traga el gesto; fuera de los chips no", () => {
    let redibujos = 0;
    const l = { elementos: [cal], herramienta: "seleccionar", camara: { zoom: 1 }, redibujar: () => { redibujos++; } } as unknown as Lienzo;
    const ev = (x: number, y: number) => ({ boton: 0, mods: { shift: false }, mundo: { x, y } }) as unknown as EventoPuntero;
    const pulsar = gestoControles(() => 0).pulsar!;
    expect(pulsar(ev(1100, 235), l)).toEqual({});
    expect(vistaCalendarioElegida()).toBe("dia");
    expect(redibujos).toBe(1);
    expect(pulsar(ev(600, 700), l)).toBeNull();
  });
});

describe("pintura del calendario", () => {
  it("sin lectura no pinta un dia libre", () => {
    const t = pintar(undefined);
    expect(t).toEqual(expect.arrayContaining(["MES", "7D", "4D", "1D", "AHORA", "SIGUE"]));
    expect(t.some((s) => s.startsWith("sin lectura del calendario"))).toBe(true);
  });
  it("AHORA y SIGUE nombran el evento en curso y el siguiente de hoy", () => {
    const t = pintar([
      evento("a", "2026-12-07T15:00:00Z", "2026-12-07T16:30:00Z"),
      evento("b", "2026-12-07T18:00:00Z", "2026-12-07T19:00:00Z"),
      evento("x", "2026-12-07T17:00:00Z", "2026-12-07T17:30:00Z", { status: "cancelled" }),
    ]);
    expect(t).toContain("queda 50m");
    expect(t.some((s) => s.startsWith("evento a"))).toBe(true);
    expect(t.some((s) => s.includes("evento b"))).toBe(true);
    expect(t.some((s) => s.includes("evento x"))).toBe(false);
  });
  it("sin nada en curso ni despues lo dice", () => {
    const t = pintar([evento("a", "2026-12-07T13:00:00Z", "2026-12-07T14:00:00Z")]);
    expect(t).toContain("nada agendado en este momento");
  });
  it("un tipo de widget desconocido lo dice en vez de pintar vacio", () => {
    expect(pintar([], { ...cal, widget: { tipo: "radar" } })).toContain("widget desconocido: radar");
  });
});

describe("tareas en el calendario", () => {
  it("solo las del dia, sin las cerradas, las sin hora antes (PintorWidget.swift:465)", () => {
    const base = { prioridad: 4, frente: null, frenteId: null, etiquetas: [], estado: null };
    const r = tareasCalendario([
      { ...base, id: "1", contenido: "b sin hora", dia: "2026-12-07", hora: null },
      { ...base, id: "2", contenido: "con hora", dia: "2026-12-07", hora: "09:00" },
      { ...base, id: "3", contenido: "otro dia", dia: "2026-12-08", hora: null },
      { ...base, id: "4", contenido: "cerrada", dia: "2026-12-07", hora: null },
    ], "2026-12-07", new Set(["4"]));
    expect(r.map((x) => x.id)).toEqual(["1", "2"]);
  });
});
