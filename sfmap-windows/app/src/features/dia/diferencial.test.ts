/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { crearDateKit as kitSfcal, GDate as GDateSfcal } from "../../../../../sfcal-windows/app/src/features/fechas";
import { layout as layoutSfcal } from "../../../../../sfcal-windows/app/src/features/solapes";
import { crearDateKit, GDate, layout } from "./index";

interface Caso { id: string; zona: string; op: string; t?: number; u?: number; n?: number; s?: string; items?: { id: string; start: number; end: number }[] }

const dir = resolve(__dirname, "../../../../../sfcal-windows/datos-ejemplo/diferencial");
const casos: Caso[] = JSON.parse(readFileSync(resolve(dir, "casos.json"), "utf8")).casos;
const esperado: { id: string; r: unknown }[] = JSON.parse(readFileSync(resolve(dir, "esperado.json"), "utf8")).resultados;

const seg = (d: Date) => d.getTime() / 1000;
const fecha = (x: number | undefined) => new Date(x! * 1000);

type Kit = ReturnType<typeof crearDateKit>;
type Fechas = { crearDateKit: (z: string) => Kit; parse: (s: string, z: string) => Date | null; format: (d: Date) => string; formatDay: (d: Date, z: string) => string };

function evaluar(c: Caso, f: Fechas): unknown {
  const kit = f.crearDateKit(c.zona);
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
    case "parse": { const d = f.parse(c.s!, c.zona); return d ? seg(d) : null; }
    case "format": return f.format(fecha(c.t));
    case "formatDay": return f.formatDay(fecha(c.t), c.zona);
    default: return undefined;
  }
}

function igual(a: unknown, b: unknown, op: string): boolean {
  if (op === "minutesIntoDay") return Math.abs((a as number) - (b as number)) < 1e-9;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  return JSON.stringify(a) === JSON.stringify(b);
}

const propio: Fechas = { crearDateKit, parse: GDate.parse, format: GDate.format, formatDay: GDate.formatDay };
const deSfcal: Fechas = { crearDateKit: kitSfcal, parse: GDateSfcal.parse, format: GDateSfcal.format, formatDay: GDateSfcal.formatDay };

const salidaSolape = (items: Caso["items"], l: typeof layout) => {
  const m = l(items!.map((x) => ({ id: x.id, start: new Date(x.start * 1000), end: new Date(x.end * 1000) })));
  const o: Record<string, { column: number; columnCount: number }> = {};
  for (const [id, p] of m) o[id] = { column: p.column, columnCount: p.columnCount };
  return o;
};

test("fechas: 850 casos del original de Calendario Z, 0 diferencias", () => {
  let n = 0;
  const difs: string[] = [];
  casos.forEach((c, i) => {
    if (c.op === "overlap") return;
    n++;
    const r = evaluar(c, propio);
    if (!igual(r, esperado[i].r, c.op)) difs.push(`${c.id} ${JSON.stringify(c)} esperado=${JSON.stringify(esperado[i].r)} obtenido=${JSON.stringify(r)}`);
  });
  expect(n).toBe(850);
  expect(difs.slice(0, 5)).toEqual([]);
});

test("solape: 150 casos del original de Calendario Z, 0 diferencias", () => {
  let n = 0;
  const difs: string[] = [];
  casos.forEach((c, i) => {
    if (c.op !== "overlap") return;
    n++;
    const r = salidaSolape(c.items, layout);
    const esp = esperado[i].r as Record<string, unknown>;
    if (JSON.stringify(Object.keys(r).sort()) !== JSON.stringify(Object.keys(esp).sort()) || Object.keys(esp).some((k) => JSON.stringify(r[k]) !== JSON.stringify(esp[k]))) {
      difs.push(c.id);
    }
  });
  expect(n).toBe(150);
  expect(difs).toEqual([]);
});

test("equivalencia con los nucleos de sfcal: las mismas salidas en los 1000 casos, sin tocarlos", () => {
  let n = 0;
  const difs: string[] = [];
  for (const c of casos) {
    n++;
    const a = c.op === "overlap" ? salidaSolape(c.items, layout) : evaluar(c, propio);
    const b = c.op === "overlap" ? salidaSolape(c.items, layoutSfcal as typeof layout) : evaluar(c, deSfcal);
    if (JSON.stringify(a) !== JSON.stringify(b)) difs.push(c.id);
  }
  expect(n).toBe(1000);
  expect(difs).toEqual([]);
});
