import { describe, expect, test } from "vitest";
import { Paneo, type EventoRueda } from "./paneo";

const ev = (dx: number, t: number, o: Partial<EventoRueda> = {}): EventoRueda => ({ dx, dy: 0, preciso: true, t, ...o });
const sem = { modo: "week" as const, activo: true };

describe("gesto horizontal (A-4.2, A-4.10)", () => {
  test("el vertical no cuenta: |dx| debe superar 1.4 veces |dy| y 0.4", () => {
    const p = new Paneo();
    expect(p.procesar({ dx: 10, dy: 10, preciso: true, t: 0 }, sem).consumir).toBe(false);
    expect(p.procesar({ dx: 14, dy: 10, preciso: true, t: 10 }, sem).consumir).toBe(false);
    expect(p.procesar({ dx: 15, dy: 10, preciso: true, t: 20 }, sem).consumir).toBe(true);
    expect(p.procesar({ dx: 0.4, dy: 0, preciso: true, t: 30 }, sem).consumir).toBe(false);
    expect(p.procesar({ dx: 0.5, dy: 0, preciso: true, t: 40 }, sem).consumir).toBe(true);
  });

  test("un gesto horizontal se consume aunque no alcance el umbral (A-4.10)", () => {
    const p = new Paneo();
    expect(p.procesar(ev(5, 0), sem)).toEqual({ consumir: true });
  });

  test("sin ventana activa o editando no hace nada (A-4.1)", () => {
    const p = new Paneo();
    expect(p.procesar(ev(500, 0), { modo: "week", activo: false })).toEqual({ consumir: false });
    expect(p.acum).toBe(0);
  });

  test("en Tareas y Flujo pasa a la vista, sin acumular (A-4.3)", () => {
    const p = new Paneo();
    for (const modo of ["tasks", "kanban"] as const) {
      expect(p.procesar(ev(500, 0), { modo, activo: true })).toEqual({ consumir: false });
    }
    expect(p.acum).toBe(0);
  });
});

describe("Día, 4 días y Semana: un día por paso (A-4.5 a A-4.7)", () => {
  test("con deltas precisos hacen falta 140; la rueda necesita 180", () => {
    const p = new Paneo();
    expect(p.procesar(ev(139, 0), sem).paso).toBeUndefined();
    expect(p.procesar(ev(1, 10), sem).paso).toEqual({ tipo: "dia", dir: 1 });
    const q = new Paneo();
    expect(q.procesar(ev(179, 0, { preciso: false }), sem).paso).toBeUndefined();
    expect(q.procesar(ev(1, 10, { preciso: false }), sem).paso).toEqual({ tipo: "dia", dir: 1 });
  });

  test("dirección: dx del navegador positivo avanza un día; negativo retrocede (el acumulado del original es el opuesto)", () => {
    const a = new Paneo();
    expect(a.procesar(ev(140, 0), sem).paso?.dir).toBe(1);
    expect(a.acum).toBeCloseTo(0);
    const b = new Paneo();
    expect(b.procesar(ev(-140, 0), sem).paso?.dir).toBe(-1);
  });

  test("al menos 0.18 s entre pasos: un movimiento fuerte da un solo paso por ventana de tiempo", () => {
    const p = new Paneo();
    expect(p.procesar(ev(400, 0), sem).paso).toBeDefined();
    expect(p.acum).toBeCloseTo(-126);
    expect(p.procesar(ev(400, 100), sem).paso).toBeUndefined();
    expect(p.procesar(ev(400, 181), sem).paso).toEqual({ tipo: "dia", dir: 1 });
  });

  test("tras cada paso el sobrante se limita a +-0.9 x umbral (sin ráfagas de arrastre)", () => {
    const p = new Paneo();
    p.procesar(ev(1000, 0), sem);
    expect(Math.abs(p.acum)).toBeCloseTo(126);
    const q = new Paneo();
    q.procesar(ev(-1000, 0), sem);
    expect(Math.abs(q.acum)).toBeCloseTo(126);
    const r = new Paneo();
    r.procesar(ev(1000, 0, { preciso: false }), sem);
    expect(Math.abs(r.acum)).toBeCloseTo(162);
  });

  test("a lo más ~5 días por segundo", () => {
    const p = new Paneo();
    let pasos = 0;
    for (let t = 0; t < 1000; t += 10) if (p.procesar(ev(300, t), sem).paso) pasos++;
    expect(pasos).toBeLessThanOrEqual(6);
    expect(pasos).toBeGreaterThanOrEqual(5);
  });
});

describe("gesto nuevo (A-4.4)", () => {
  test("un silencio de más de 0.35 s reinicia el acumulado", () => {
    const p = new Paneo();
    p.procesar(ev(100, 0), sem);
    expect(p.acum).toBe(-100);
    p.procesar(ev(30, 300), sem);
    expect(p.acum).toBe(-130);
    expect(p.procesar(ev(100, 700), sem).paso).toBeUndefined();
    expect(p.acum).toBe(-100);
  });
});

describe("Mes, Año y Agenda: un gesto = un periodo (A-4.9)", () => {
  const mes = { modo: "month" as const, activo: true };
  test("umbral 55 con deltas precisos y 8 sin ellos; una sola vez por gesto", () => {
    const p = new Paneo();
    expect(p.procesar(ev(54, 0), mes).paso).toBeUndefined();
    expect(p.procesar(ev(2, 10), mes).paso).toEqual({ tipo: "periodo", dir: 1 });
    expect(p.procesar(ev(300, 20), mes).paso).toBeUndefined();
    const q = new Paneo();
    expect(q.procesar(ev(8, 0, { preciso: false }), mes).paso).toBeUndefined();
    expect(q.procesar(ev(1, 10, { preciso: false }), mes).paso).toEqual({ tipo: "periodo", dir: 1 });
  });

  test("dx positivo del navegador avanza y negativo retrocede; vale en Año y Agenda", () => {
    for (const modo of ["month", "year", "agenda"] as const) {
      expect(new Paneo().procesar(ev(60, 0), { modo, activo: true }).paso?.dir).toBe(1);
      expect(new Paneo().procesar(ev(-60, 0), { modo, activo: true }).paso?.dir).toBe(-1);
    }
  });

  test("tras el silencio de 0.35 s el siguiente gesto vuelve a dar un periodo", () => {
    const p = new Paneo();
    expect(p.procesar(ev(60, 0), mes).paso).toBeDefined();
    expect(p.procesar(ev(60, 100), mes).paso).toBeUndefined();
    expect(p.procesar(ev(60, 600), mes).paso).toEqual({ tipo: "periodo", dir: 1 });
  });
});
