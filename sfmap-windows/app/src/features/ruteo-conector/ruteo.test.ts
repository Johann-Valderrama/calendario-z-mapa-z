import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { crear, el, elementos as elementosDe, parse, type Elemento } from "../modelo";
import { igualJson, puntosDe, type Punto } from "../lienzo";
import {
  bocaDelLado, colapsarColineales, enAngulosRectos, huerfanos, ladoIntencional, ortogonal,
  pegarALosBordes, reencaminarAfectados, rerutear, reruteaTodo, rutaDe, rutear, anclaje, type Obstaculo,
} from "./index";
import { MonticuloMin } from "./ruteo";


const TU_NEGOCIO = fileURLToPath(new URL("../../../../plantillas/tu-negocio/Tu-negocio.sfmap", import.meta.url));
const ORIGINAL = process.env.SFMAP_ORIGINAL ?? "";
const MAPA = ORIGINAL ? join(ORIGINAL, "templates", "mapa-de-claridad", "Mapa-de-Claridad.sfmap") : "";

const cargar = (ruta: string): Elemento[] => elementosDe(parse(readFileSync(ruta, "utf8")).document);

interface Fila { id: string; ruteo: string; codos: boolean; exacto: boolean; geometrico: boolean; desvio: number }

function desvio(a: readonly Punto[], b: readonly Punto[]): number {
  if (a.length !== b.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i].x - b[i].x), Math.abs(a[i].y - b[i].y));
  return m;
}

function comparar(els: Elemento[]): Fila[] {
  return els.filter((e) => el.tipo(e) === "connector").map((c) => {
    const guardada = puntosDe(c.points), nueva = rutaDe(c, els);
    const d = desvio(guardada, nueva);
    return {
      id: el.id(c), ruteo: typeof c.routing === "string" ? c.routing : "ortogonal",
      codos: Array.isArray(c.waypoints) && c.waypoints.length > 0,
      exacto: d <= 0.5,
      geometrico: desvio(colapsarColineales(guardada), colapsarColineales(nueva)) <= 0.5,
      desvio: desvio(colapsarColineales(guardada), colapsarColineales(nueva)),
    };
  });
}

function informe(nombre: string, filas: Fila[]) {
  const exactos = filas.filter((f) => f.exacto).length, geo = filas.filter((f) => f.geometrico).length;
  const peor = filas.reduce((p, f) => (f.desvio > p.desvio ? f : p), filas[0]);
  console.log(`[2h] ${nombre}: ${filas.length} conectores; exactos ${exactos}/${filas.length}; misma polilinea ${geo}/${filas.length}; `
    + `peor desvio ${peor.desvio} (${peor.id}); con codos ${filas.filter((f) => f.codos).length}`);
  for (const f of filas.filter((x) => !x.exacto)) console.log(`[2h]   no exacto: ${f.id} (${f.ruteo}, codos=${f.codos}) desvio polilinea ${f.desvio}`);
}

describe("(A) re-rutear sin mover reproduce los points guardados", () => {
  it("Tu-negocio: 5 conectores", () => {
    const els = cargar(TU_NEGOCIO);
    const filas = comparar(els);
    informe("Tu-negocio", filas);
    expect(filas.length).toBe(5);
    for (const f of filas) expect(f.geometrico, f.id).toBe(true);
    for (const c of els.filter((e) => el.tipo(e) === "connector")) {
      expect(igualJson(rutear(c, els).waypoints, c.waypoints), el.id(c)).toBe(true);
    }
  });

  it.skipIf(!MAPA || !existsSync(MAPA))("Mapa-de-Claridad: 19 conectores (SFMAP_ORIGINAL)", () => {
    const els = cargar(MAPA);
    const filas = comparar(els);
    informe("Mapa-de-Claridad", filas);
    expect(filas.length).toBe(19);
    for (const f of filas) expect(f.geometrico, f.id).toBe(true);
    for (const f of filas) expect(f.exacto, f.id).toBe(true);
  });
});


const caja = (id: string, x: number, y: number, w: number, h: number): Elemento => ({
  ...crear.figura("rect", { x, y, width: w, height: h }, 1, "", "card", undefined, { ahora: 0 }), id,
});
const obst = (id: string, x: number, y: number, w: number, h: number, pieAlto = 0): Obstaculo =>
  ({ id, caja: { x, y, width: w, height: h }, pieAlto });
const ortogonalTodo = (r: readonly Punto[]) => r.every((p, i) => i === 0 || Math.abs(p.x - r[i - 1].x) < 0.5 || Math.abs(p.y - r[i - 1].y) < 0.5);
function entra(p: Punto, q: Punto, c: { x: number; y: number; width: number; height: number }): boolean {
  const x0 = Math.min(p.x, q.x) + 1, x1 = Math.max(p.x, q.x) - 1, y0 = Math.min(p.y, q.y) + 1, y1 = Math.max(p.y, q.y) - 1;
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return false;
  return x0 < c.x + c.width - 1 && c.x + 1 < x1 && y0 < c.y + c.height - 1 && c.y + 1 < y1;
}

describe("(B) RuteoRapidoTests.swift", () => {
  it("el monticulo saca siempre el menor", () => {
    const m = new MonticuloMin<number>(50, (a, b) => a < b);
    for (const x of [99, 3, 77, 3, 41, 1, 100, 8, 8, 0, 62]) m.meter(x);
    const salida: number[] = [];
    for (let x = m.sacar(); x !== undefined; x = m.sacar()) salida.push(x);
    expect(salida).toEqual([...salida].sort((a, b) => a - b));
    expect(salida.length).toBe(12);
  });

  it("la ruta rapida es ortogonal", () => {
    const els = [caja("A", 0, 0, 200, 120), caja("B", 420, 300, 200, 120), caja("C", 40, 420, 200, 120)];
    for (const [a, b] of [["A", "B"], ["B", "C"], ["C", "A"]]) {
      const c = crear.conector(a, b);
      const r = rutaDe(c, [...els, c], { rapido: true });
      expect(r.length).toBeGreaterThanOrEqual(2);
      expect(ortogonalTodo(r), `${a}->${b}`).toBe(true);
    }
  });

  it("un obstaculo lejano no cambia la ruta; uno en medio si", () => {
    const a = caja("A", 0, 0, 200, 120), b = caja("B", 500, 0, 200, 120), c = crear.conector("A", "B");
    const sin = rutaDe(c, [a, b, c]), con = rutaDe(c, [a, b, caja("Z", 6000, 6000, 300, 300), c]);
    expect(desvio(sin, con)).toBeLessThanOrEqual(0.5);
    const b2 = caja("B", 600, 0, 200, 120);
    const libre = rutaDe(c, [a, b2, c]), rodeo = rutaDe(c, [a, b2, caja("M", 300, -40, 200, 200), c]);
    expect(rodeo.length).toBeGreaterThan(libre.length);
  });
});

describe("(B) LienzoTests.swift: puertos y conectores", () => {
  it("anclaje fijo y boca sur bajo el pie", () => {
    const o = obst("a", 0, 0, 100, 100);
    expect(anclaje(o, { x: 500, y: 50 }, 0, "w").x).toBe(0);
    expect(anclaje(o, { x: 500, y: 50 }, 0).x).toBe(100);
    expect(bocaDelLado(obst("a", 0, 0, 100, 100, 30), "s", 0).y).toBe(130);
  });

  it("el router esquiva y sale ortogonal", () => {
    const a = obst("a", 0, 0, 80, 60), b = obst("b", 400, 0, 80, 60), medio = obst("m", 180, -40, 80, 140);
    const ruta = ortogonal(a, b, [a, b, medio]);
    expect(ruta).not.toBeNull();
    const p = pegarALosBordes(ruta!, a, b, "e", "w");
    expect(ortogonalTodo(p)).toBe(true);
    for (let i = 0; i + 1 < p.length; i++) expect(entra(p[i], p[i + 1], medio.caja)).toBe(false);
  });

  it("la flecha jamas entra en una caja (17 combinaciones de lados)", () => {
    const cajas = [{ x: 0, y: 0, width: 300, height: 340 }, { x: 330, y: 500, width: 300, height: 360 }];
    const casos: [string | undefined, string | undefined][] = [[undefined, undefined]];
    for (const x of ["n", "e", "s", "w"]) for (const y of ["n", "e", "s", "w"]) casos.push([x, y]);
    for (const [lA, lB] of casos) {
      const a = caja("A", 0, 0, 300, 340), b = caja("B", 330, 500, 300, 360);
      const c = crear.conector("A", "B", -1, lA, lB);
      const r = rutaDe(c, [a, b, c]);
      const et = `${lA ?? "auto"}->${lB ?? "auto"}`;
      expect(r.length, et).toBeGreaterThanOrEqual(2);
      expect(ortogonalTodo(r), et).toBe(true);
      for (let i = 0; i + 1 < r.length; i++) for (const k of cajas) expect(entra(r[i], r[i + 1], k), `${et} tramo ${i}`).toBe(false);
    }
  });

  it("sale perpendicular a su boca", () => {
    const a = caja("A", 0, 0, 300, 340), b = caja("B", 330, 500, 300, 360);
    const r = rutaDe(crear.conector("A", "B", -1, "e", "n"), [a, b]);
    expect(Math.abs(r[0].y - r[1].y)).toBeLessThanOrEqual(0.5);
    expect(r[0].x).toBeCloseTo(300, 1);
    expect(r[1].x).toBeGreaterThan(r[0].x);
    expect(Math.abs(r[r.length - 1].x - r[r.length - 2].x)).toBeLessThanOrEqual(0.5);
    expect(r[r.length - 1].y).toBeCloseTo(500, 1);
  });

  it("un codo detras de la boca no mete la linea en su caja", () => {
    const a = caja("A", 0, 0, 300, 340), b = caja("B", 330, 500, 300, 360);
    const c = { ...crear.conector("A", "B", -1, "e", "w"), waypoints: [{ x: 150, y: 430 }] };
    const r = rutaDe(c, [a, b, c]);
    for (let i = 0; i + 1 < r.length; i++) expect(entra(r[i], r[i + 1], { x: 0, y: 0, width: 300, height: 340 })).toBe(false);
  });

  it("lado intencional", () => {
    const o = obst("a", 0, 0, 200, 120);
    expect(ladoIntencional(o, { x: 195, y: 60 })).toBe("e");
    expect(ladoIntencional(o, { x: 5, y: 60 })).toBe("w");
    expect(ladoIntencional(o, { x: 100, y: 5 })).toBe("n");
    expect(ladoIntencional(o, { x: 100, y: 115 })).toBe("s");
    expect(ladoIntencional(o, { x: 100, y: 60 })).toBeNull();
    expect(ladoIntencional(o, { x: 120, y: 70 })).toBeNull();
  });

  it("mover re-rutea sus flechas; los demas conectores no cambian", () => {
    const a = caja("A", 0, 0, 80, 60), b = caja("B", 400, 0, 80, 60), d = caja("D", 0, 600, 80, 60), e = caja("E", 400, 600, 80, 60);
    const c1 = { ...crear.conector("A", "B"), id: "c1" }, c2 = { ...crear.conector("D", "E"), id: "c2" };
    const base = reruteaTodo([a, b, d, e, c1, c2], { ahora: 1 });
    const antes = puntosDe(base[4].points);
    expect(antes.length).toBeGreaterThan(0);
    const movida = base.map((x) => (el.id(x) === "A" ? el.mover(x, 0, 300, { ahora: 2 }) : x));
    const parche = reencaminarAfectados(movida, ["A"], { ahora: 3 });
    expect(parche.map(el.id)).toEqual(["c1"]);
    expect(puntosDe(parche[0].points)[0].y).not.toBe(antes[0].y);
    expect(rerutear(movida, ["A"])[5]).toBe(movida[5]);
    expect(reencaminarAfectados(base, ["A"])).toEqual([]);
  });

  it("borrar un extremo deja el conector huerfano", () => {
    const a = caja("A", 0, 0, 80, 60), c = { ...crear.conector("A", "B"), id: "c" };
    expect([...huerfanos([a, c])]).toEqual(["c"]);
    expect(rutaDe(c, [a, c])).toEqual([]);
  });
});

describe("(B) LienzoTests.swift: codos en angulo recto", () => {
  const pasaPor = (r: Punto[], p: Punto) => r.some((a, i) => {
    if (i === 0) return false;
    const b = r[i - 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    if (l2 === 0) return false;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)) < 0.6;
  });
  it("el codo sale en angulos rectos y pasa por el punto", () => {
    const r = enAngulosRectos([{ x: 0, y: 0 }, { x: 100, y: 80 }, { x: 220, y: 10 }]);
    expect(ortogonalTodo(r)).toBe(true);
    expect(pasaPor(r, { x: 100, y: 80 })).toBe(true);
  });
  it("lo recto no gana esquinas", () => {
    expect(enAngulosRectos([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 90 }]).length).toBe(3);
  });
  it("no se dobla sobre si misma", () => {
    const r = enAngulosRectos([{ x: 0, y: 0 }, { x: 500, y: 200 }, { x: 1000, y: 0 }], "h");
    const v: number[] = [];
    for (let i = 0; i + 1 < r.length; i++) if (Math.abs(r[i].x - r[i + 1].x) < 0.5) v.push(r[i].x);
    expect(new Set(v).size).toBe(v.length);
    expect(pasaPor(r, { x: 500, y: 200 })).toBe(true);
  });
});
