import { describe, expect, test } from "vitest";
import { crearDateKit } from "../fechas";
import { OverlapLayout, type LayoutItem } from "./index";

const kit = crearDateKit("America/Bogota");
const date = (h: number, m = 0) => kit.fecha(2026, 8, 15, h, m);
const item = (id: string, start: Date, end: Date): LayoutItem => ({ id, start, end });
const pos = (items: LayoutItem[]) => OverlapLayout.layout(items);

describe("OverlapLayoutTests", () => {
  test("testNoOverlapSingleColumn", () => {
    const p = pos([item("a", date(9), date(10)), item("b", date(10), date(11)), item("c", date(14), date(15))]);
    expect(p.get("a")).toEqual({ id: "a", column: 0, columnCount: 1 });
    expect(p.get("b")).toEqual({ id: "b", column: 0, columnCount: 1 });
    expect(p.get("c")).toEqual({ id: "c", column: 0, columnCount: 1 });
  });

  test("testTwoOverlappingSplitInTwoColumns", () => {
    const p = pos([item("a", date(9), date(11)), item("b", date(10), date(12))]);
    expect(p.get("a")?.column).toBe(0);
    expect(p.get("b")?.column).toBe(1);
    expect(p.get("a")?.columnCount).toBe(2);
    expect(p.get("b")?.columnCount).toBe(2);
  });

  test("testChainReusesFreedColumn", () => {
    const p = pos([item("a", date(9), date(11)), item("b", date(9), date(10)), item("c", date(10), date(11))]);
    expect(p.get("a")?.column).toBe(0);
    expect(p.get("b")?.column).toBe(1);
    expect(p.get("c")?.column).toBe(1);
    expect([...p.values()].map((v) => v.columnCount)).toEqual([2, 2, 2]);
  });

  test("testSeparateClustersDontShareWidth", () => {
    const p = pos([item("a", date(9), date(10, 30)), item("b", date(9, 30), date(10)), item("c", date(15), date(16))]);
    expect(p.get("a")?.columnCount).toBe(2);
    expect(p.get("c")?.columnCount).toBe(1);
  });

  test("testTripleOverlap", () => {
    const p = pos([item("a", date(9), date(12)), item("b", date(9, 30), date(11)), item("c", date(10), date(11, 30))]);
    expect(new Set([...p.values()].map((v) => v.column))).toEqual(new Set([0, 1, 2]));
    expect([...p.values()].map((v) => v.columnCount)).toEqual([3, 3, 3]);
  });
});
