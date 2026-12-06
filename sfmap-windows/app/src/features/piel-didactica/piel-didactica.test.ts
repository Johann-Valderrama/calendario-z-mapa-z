import { beforeAll, describe, expect, it } from "vitest";
import { temaClaro } from "../tema";
import { pintarDidactico, ROLES_DIDACTICOS } from ".";

function ctxFalso() {
  const textos: string[] = [];
  const llamadas: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(obj, k) {
      if (k in obj) return obj[k];
      if (k === "fillText") return (s: string) => { textos.push(s); llamadas.push("fillText"); };
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => { llamadas.push(String(k)); };
    },
    set(obj, k, v) { obj[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, textos, llamadas };
}

const caja = { id: "d", type: "shape", x: 0, y: 0, width: 300, height: 300 };

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} ellipse() {} moveTo() {} arcTo() {} closePath() {} addPath() {} };
  }
});

describe("piel didactica (PintorDidactico.swift)", () => {
  it("solo los cuatro roles; cualquier otro no se toca", () => {
    expect(ROLES_DIDACTICOS).toEqual(["circulo", "momentum", "termometro", "parrilla"]);
    const { ctx, llamadas } = ctxFalso();
    expect(pintarDidactico(ctx, { ...caja, role: "card" }, temaClaro)).toBe(false);
    expect(llamadas).toEqual([]);
  });
  it("termometro: sin pct dice 'sin dato', nunca 0; con pct redondea", () => {
    const a = ctxFalso();
    pintarDidactico(a.ctx, { ...caja, role: "termometro", termometro: { rotulo: "Dia 1" } }, temaClaro);
    expect(a.textos).toEqual(["sin dato", "Dia 1"]);
    const b = ctxFalso();
    pintarDidactico(b.ctx, { ...caja, role: "termometro", termometro: { pct: 20.5 } }, temaClaro);
    expect(b.textos).toEqual(["21%"]);
  });
  it("circulo en mayusculas; momentum con menos de dos items no pinta", () => {
    const a = ctxFalso();
    pintarDidactico(a.ctx, { ...caja, role: "circulo", rotulo: "objetivo" }, temaClaro);
    expect(a.textos.join(" ")).toContain("OBJETIVO");
    const b = ctxFalso();
    expect(pintarDidactico(b.ctx, { ...caja, role: "momentum", momentum: { items: ["uno"] } }, temaClaro)).toBe(true);
    expect(b.textos).toEqual([]);
  });
  it("parrilla: una celda por texto", () => {
    const { ctx, textos } = ctxFalso();
    pintarDidactico(ctx, { ...caja, role: "parrilla", parrilla: { celdas: ["a", "b", "c", "d"], columnas: 2 } }, temaClaro);
    expect(textos).toEqual(["a", "b", "c", "d"]);
  });
});
