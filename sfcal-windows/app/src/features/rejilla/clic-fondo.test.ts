import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fijarReloj } from "../app";
import { appDePrueba } from "../app/pruebas";
import { montarCrear, MS_DOBLE_CLIC } from "./crear-vista";
import { HORAS_COMPLETAS } from "./geometria";

type Oyente = (ev: unknown) => void;

function elementoFalso(): Record<string, unknown> {
  return { dataset: {}, style: {}, append() {}, setAttribute() {}, hidden: false, className: "", textContent: "" };
}

function gridFalso() {
  const oyentes = new Map<string, Oyente>();
  const grid = {
    clientWidth: 700,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener: (t: string, f: Oyente) => oyentes.set(t, f),
    removeEventListener: (t: string) => oyentes.delete(t),
    setPointerCapture() {},
  };
  return { grid: grid as unknown as HTMLElement, disparar: (t: string, ev: unknown) => oyentes.get(t)?.(ev) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Element", class {});
  vi.stubGlobal("document",{ createElement: elementoFalso, createElementNS: elementoFalso });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fijarReloj(null);
});

async function montar() {
  const app = await appDePrueba();
  const { grid, disparar } = gridFalso();
  const crear = montarCrear(app, grid, HORAS_COMPLETAS);
  app.estado.poner({ selectedEventId: "ev002", editingEventId: "ev002" });
  const clic = (detail: number) => crear.clicDelFondo({ detail, target: null } as unknown as MouseEvent);
  return { app, crear, clic, disparar };
}

test("un clic simple en el fondo deselecciona solo después del intervalo de doble clic", async () => {
  const { app, clic } = await montar();
  clic(1);
  expect(app.estado.selectedEventId).toBe("ev002");
  vi.advanceTimersByTime(MS_DOBLE_CLIC - 1);
  expect(app.estado.selectedEventId).toBe("ev002");
  vi.advanceTimersByTime(1);
  expect(app.estado.selectedEventId).toBeNull();
  expect(app.estado.editingEventId).toBeNull();
});

test("un doble clic en el fondo deja la selección y el editor igual", async () => {
  const { app, clic, disparar } = await montar();
  clic(1);
  vi.advanceTimersByTime(MS_DOBLE_CLIC / 2);
  clic(2);
  disparar("dblclick", { target: null, clientX: 100, clientY: 300, detail: 2 });
  vi.advanceTimersByTime(MS_DOBLE_CLIC * 2);
  expect(app.estado.selectedEventId).toBe("ev002");
  expect(app.estado.editingEventId).toBe("ev002");
});
