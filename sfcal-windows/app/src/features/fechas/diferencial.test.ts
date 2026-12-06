/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { crearDateKit, GDate } from "./index";


interface Caso { id: string; zona: string; op: string; t?: number; u?: number; n?: number; s?: string }
const dir = resolve(__dirname, "../../../../datos-ejemplo/diferencial");
const casos: Caso[] = JSON.parse(readFileSync(resolve(dir, "casos.json"), "utf8")).casos;
const esperado: { id: string; r: unknown }[] = JSON.parse(readFileSync(resolve(dir, "esperado.json"), "utf8")).resultados;

const seg = (d: Date) => d.getTime() / 1000;
const fecha = (x: number | undefined) => new Date(x! * 1000);

function evaluar(c: Caso): unknown {
  const kit = crearDateKit(c.zona);
  switch (c.op) {
    case "startOfDay": return seg(kit.startOfDay(fecha(c.t)));
    case "startOfWeek": return seg(kit.startOfWeek(fecha(c.t)));
    case "startOfMonth": return seg(kit.startOfMonth(fecha(c.t)));
    case "weekDays": return kit.weekDays(fecha(c.t)).map(seg);
    case "monthGrid": return kit.monthGrid(fecha(c.t)).map(seg);
    case "addDays": return seg(kit.addDays(fecha(c.t), c.n!));
    case "addWeeks": return seg(kit.addWeeks(fecha(c.t), c.n!));
    case "addMonths": return seg(kit.addMonths(fecha(c.t), c.n!));
    case "minutesIntoDay": return kit.minutesIntoDay(fecha(c.t));
    case "isSameDay": return kit.isSameDay(fecha(c.t), fecha(c.u));
    case "parse": { const d = GDate.parse(c.s!, c.zona); return d ? seg(d) : null; }
    case "format": return GDate.format(fecha(c.t));
    case "formatDay": return GDate.formatDay(fecha(c.t), c.zona);
    default: return undefined;
  }
}

function igual(a: unknown, b: unknown, op: string): boolean {
  if (op === "minutesIntoDay") return Math.abs((a as number) - (b as number)) < 1e-9;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  return JSON.stringify(a) === JSON.stringify(b);
}

test("diferencial de fechas: 0 diferencias contra el original", () => {
  expect(esperado.length).toBe(casos.length);
  let comparados = 0;
  const difs: string[] = [];
  casos.forEach((c, i) => {
    expect(esperado[i].id).toBe(c.id);
    if (c.op === "overlap") return;
    comparados++;
    const obtenido = evaluar(c);
    if (!igual(obtenido, esperado[i].r, c.op)) {
      difs.push(`${c.id} ${c.zona} ${c.op} entrada=${JSON.stringify(c)} esperado=${JSON.stringify(esperado[i].r)} obtenido=${JSON.stringify(obtenido)}`);
    }
  });
  expect(comparados).toBe(850);
  expect(difs.slice(0, 10)).toEqual([]);
  expect(difs.length).toBe(0);
});

test("los casos de referencia se reproducen: Santiago 2026-09-06 y 38 parse null", () => {
  const santiago = casos.findIndex((c) => c.op === "parse" && c.zona === "America/Santiago" && c.s === "2026-09-06");
  expect(esperado[santiago].r).toBeNull();
  const nulos = casos.filter((c, i) => c.op === "parse" && esperado[i].r === null);
  expect(nulos.length).toBe(38);
  expect(nulos.every((c) => GDate.parse(c.s!, c.zona) === null)).toBe(true);
});
