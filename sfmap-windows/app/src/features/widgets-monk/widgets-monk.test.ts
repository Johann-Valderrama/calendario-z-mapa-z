import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { crearDateKit, type CalEvent, type CalendarInfo } from "../dia";
import { estadoVacio, type EstadoDia } from "../fuentes-dia";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import { pintarWidget } from "../widgets-dia";
import { activarWidgetMonk, pintarCuerpoMonk } from ".";

const kit = crearDateKit("America/Bogota");
const ahora = new Date("2026-12-06T15:40:00Z");
const monk: Elemento = { id: "m", type: "shape", role: "widget", x: 0, y: 0, width: 900, height: 1200, opacity: 1, widget: { tipo: "monk" } };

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

const cal = (id: string, summary: string): CalendarInfo => ({ id, accountId: "a", summary, bgColorHex: "#4285f4", fgColorHex: "#ffffff", accessRole: "owner", isPrimary: false });
const evento = (id: string, calendarId: string, summary: string, desde: string, hasta: string, extra: Partial<CalEvent> = {}): CalEvent => ({
  id, calendarId, accountId: "a", summary, start: new Date(desde), end: new Date(hasta), isAllDay: false, status: "confirmed", pending: false, ...extra,
});

function pintar(dia: EstadoDia, cuando = ahora, e = monk) {
  const { ctx, textos } = ctxFalso();
  pintarCuerpoMonk(ctx, e, temaClaro, { dia, kit, ahora: cuando });
  return textos;
}

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} rect() {} ellipse() {} moveTo() {} lineTo() {} arcTo() {} closePath() {} };
  }
});

describe("monk sin dato", () => {
  it("sin ninguna lectura dice sin lectura y sin registro, nunca 0/6", () => {
    const t = pintar(estadoVacio());
    expect(t).toContain("sin lectura");
    expect(t).toContain("sin registro");
    expect(t).toContain("sin registro en esta máquina · ~/.sfcal/habitos.json");
    expect(t.some((s) => /^0\/\d+$/.test(s))).toBe(false);
  });
  it("una lectura vieja dice desde cuando (PintorWidget.swift:748-750 con la vara del calendario)", () => {
    const dia = estadoVacio();
    dia.eventos = { valor: [], alDia: new Date(ahora.getTime() - 30 * 60_000) };
    expect(pintar(dia)).toContain("sin dato desde 10:10");
  });
  it("el fallo del calendario se nombra recortado a 38", () => {
    const dia = estadoVacio();
    dia.eventos = { fallo: "sin token de Calendario Z en ~/.sfcal" };
    expect(pintar(dia)).toContain("sin dato · sin token de Calendario Z en ~/.sfcal");
  });
  it("un archivo de habitos sin marcas de hoy si es 0/6: es un dato", () => {
    const dia = estadoVacio();
    dia.habitos = { valor: { marcas: {}, escritoEn: null }, alDia: ahora };
    const t = pintar(dia);
    expect(t).toContain("0/6");
    expect(t).not.toContain("sin registro");
  });
});

describe("monk con datos", () => {
  const dia = estadoVacio();
  dia.calendarios = [cal("p", "Ana"), cal("od", "Objetivo del día"), cal("os", "Objetivo semana")];
  dia.eventos = {
    alDia: ahora,
    valor: [
      evento("s", "os", "Meta de la semana", "2026-12-06T05:00:00Z", "2026-12-07T05:00:00Z", { isAllDay: true }),
      evento("o", "od", "Cerrar la propuesta", "2026-12-06T05:00:00Z", "2026-12-07T05:00:00Z", { isAllDay: true, notes: "Antes de las 5 pm [obj-dia]" }),
      evento("d", "p", "Deep work", "2026-12-06T11:30:00Z", "2026-12-06T17:00:00Z"),
      evento("x", "p", "Cancelado", "2026-12-06T18:00:00Z", "2026-12-06T19:00:00Z", { status: "cancelled" }),
      evento("m", "p", "Mañana", "2026-12-07T15:00:00Z", "2026-12-07T16:00:00Z"),
    ],
  };
  dia.habitos = { valor: { marcas: { despertar: "hecho", profundo: "hecho", cierre: "fallado" }, escritoEn: null }, alDia: ahora };

  it("el objetivo es el de nivel DIA que cubre hoy, con la nota limpia", () => {
    const t = pintar(dia);
    expect(t).toContain("al día 10:40");
    expect(t).toContain("Cerrar la propuesta");
    expect(t).toContain("Antes de las 5 pm");
    expect(t).not.toContain("Meta de la semana");
  });
  it("la rutina son los eventos reales de hoy sin objetivos ni cancelados", () => {
    const t = pintar(dia);
    expect(t).toContain("Deep work");
    expect(t).toContain("06:30–12:00");
    expect(t).not.toContain("Cancelado");
    expect(t).not.toContain("Mañana");
    expect(t).toContain("2/6");
  });
  it("sin eventos de hoy cae a la rutina canonica y pide el objetivo", () => {
    const vacio = estadoVacio();
    vacio.eventos = { valor: [], alDia: ahora };
    const t = pintar(vacio);
    expect(t).toContain("Sin objetivo firmado para hoy");
    expect(t).toContain("Libre");
  });
  it("el dia N se cuenta desde el 1 de enero y se acota a 90", () => {
    const t = pintar(dia, new Date("2026-02-14T15:00:00Z"));
    expect(t).toContain("45");
    expect(t).toContain("quedan 45 · termina 31 mar");
    expect(pintar(dia)).toContain("quedan 0 · termina 31 mar");
  });
});

describe("registro en el despacho de widgets", () => {
  let quitar: (() => void) | null = null;
  afterEach(() => { quitar?.(); quitar = null; });
  it("activado, el widget monk se pinta; quitado, vuelve a no pintar nada", () => {
    const { ctx, textos } = ctxFalso();
    quitar = activarWidgetMonk();
    pintarWidget(ctx, monk, temaClaro, { dia: estadoVacio(), kit, ahora });
    expect(textos[0]).toBe("MONK MODE");
    quitar();
    quitar = null;
    const otra = ctxFalso();
    pintarWidget(otra.ctx, monk, temaClaro, { dia: estadoVacio(), kit, ahora });
    expect(otra.textos).toEqual([]);
  });
});
