/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { layout } from "./index";


interface Caso { id: string; op: string; items?: { id: string; start: number; end: number }[] }
const dir = resolve(__dirname, "../../../../datos-ejemplo/diferencial");
const casos: Caso[] = JSON.parse(readFileSync(resolve(dir, "casos.json"), "utf8")).casos;
const esperado: { id: string; r: unknown }[] = JSON.parse(readFileSync(resolve(dir, "esperado.json"), "utf8")).resultados;

test("diferencial de solapes: 0 diferencias contra el original", () => {
  const difs: string[] = [];
  let comparados = 0;
  casos.forEach((c, i) => {
    if (c.op !== "overlap") return;
    comparados++;
    const items = c.items!.map((x) => ({ id: x.id, start: new Date(x.start * 1000), end: new Date(x.end * 1000) }));
    const obtenido: Record<string, { column: number; columnCount: number }> = {};
    for (const [id, p] of layout(items)) obtenido[id] = { column: p.column, columnCount: p.columnCount };
    const esp = esperado[i].r as Record<string, unknown>;
    const claves = (o: object) => Object.keys(o).sort();
    if (JSON.stringify(claves(obtenido)) !== JSON.stringify(claves(esp)) || claves(esp).some((k) => JSON.stringify(obtenido[k]) !== JSON.stringify(esp[k]))) {
      difs.push(`${c.id} entrada=${JSON.stringify(c.items)} esperado=${JSON.stringify(esp)} obtenido=${JSON.stringify(obtenido)}`);
    }
  });
  expect(comparados).toBe(150);
  expect(difs.slice(0, 10)).toEqual([]);
});
