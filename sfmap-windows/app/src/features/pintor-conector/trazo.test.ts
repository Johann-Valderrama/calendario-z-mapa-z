import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { cajaCamino, cajaEtiqueta, controles, muestras, punto, puntaFin, puntaInicio, redondeada } from "./trazo";

const con = (o: Record<string, unknown>) => ({ type: "connector", ...o }) as unknown as Elemento;
const pts = (...p: [number, number][]) => p.map(([x, y]) => ({ x, y }));

describe("controles (cubica ports)", () => {
  const e = con({ routing: "curva", curveStyle: "ports", fromPort: "e", toPort: "w", points: pts([0, 0], [100, 0]) });
  it("d = clamp(dist*0.42, 36, 600) y sale por el lado del puerto", () => {
    const [a, b] = controles(e)!;
    expect(a).toEqual({ x: 42, y: 0 });
    expect(b).toEqual({ x: 58, y: 0 });
  });
  it("defaults s y n; sin curveStyle ports no hay cubica", () => {
    const [a, b] = controles(con({ routing: "curva", curveStyle: "ports", points: pts([0, 0], [10, 10]) }))!;
    expect(a).toEqual({ x: 0, y: 36 });
    expect(b).toEqual({ x: 10, y: -26 });
    expect(controles(con({ routing: "curva", points: pts([0, 0], [10, 10]) }))).toBeNull();
    expect(controles(con({ routing: "ortogonal", curveStyle: "ports", points: pts([0, 0], [10, 10]) }))).toBeNull();
  });
});

describe("muestras y punto", () => {
  it("curva de 2 puntos = 65 muestras que empiezan y acaban en los extremos", () => {
    const m = muestras(con({ routing: "curva", points: pts([0, 0], [100, 50]) }));
    expect(m).toHaveLength(65);
    expect(m[0]).toEqual({ x: 0, y: 0 });
    expect(m[64].x).toBeCloseTo(100);
    expect(m[64].y).toBeCloseTo(50);
  });
  it("polilinea: punto por longitud de arco", () => {
    const e = con({ routing: "ortogonal", points: pts([0, 0], [100, 0], [100, 100]) });
    expect(punto(e, 0.5)).toEqual({ x: 100, y: 0 });
    expect(punto(e, 0.75)).toEqual({ x: 100, y: 50 });
    expect(muestras(e)).toHaveLength(3);
  });
});

describe("redondeada", () => {
  const e = con({ cornerRadius: 10, points: pts([0, 0], [100, 0], [100, 100]) });
  it("1 + 17 + 1 puntos por codo y respeta extremos", () => {
    const r = redondeada(e)!;
    expect(r).toHaveLength(2 + 1 + 16);
    expect(r[0]).toEqual({ x: 0, y: 0 });
    expect(r[1]).toEqual({ x: 90, y: 0 });
    expect(r[r.length - 1]).toEqual({ x: 100, y: 100 });
  });
  it("sin radio o con 2 puntos no aplica", () => {
    expect(redondeada(con({ points: pts([0, 0], [100, 0], [100, 100]) }))).toBeNull();
    expect(redondeada(con({ cornerRadius: 10, points: pts([0, 0], [100, 0]) }))).toBeNull();
  });
});

describe("puntas y caja", () => {
  it("headEnd gana a arrowEnd; arrowEnd false = ninguna", () => {
    expect(puntaFin(con({}))).toBe("flecha");
    expect(puntaFin(con({ arrowEnd: false }))).toBe("ninguna");
    expect(puntaFin(con({ arrowEnd: false, headEnd: "rombo" }))).toBe("rombo");
    expect(puntaInicio(con({}))).toBe("ninguna");
  });
  it("cajaCamino incluye los controles de la cubica", () => {
    const e = con({ routing: "curva", curveStyle: "ports", fromPort: "n", toPort: "n", points: pts([0, 0], [100, 0]) });
    const c = cajaCamino(e)!;
    expect(c.y).toBeCloseTo(-42);
    expect(c.width).toBe(100);
  });
});

describe("cajaEtiqueta", () => {
  const e = con({ routing: "ortogonal", points: pts([0, 0], [200, 0]) });
  it("sin obstaculos: centrada en t=0.5 y dy=0", () => {
    expect(cajaEtiqueta(e, 40, 20, [])).toEqual({ x: 80, y: -10, width: 40, height: 20 });
  });
  it("con un obstaculo sobre el centro busca aire (otro t o dy)", () => {
    const r = cajaEtiqueta(e, 40, 20, [{ x: 70, y: -15, width: 60, height: 30 }]);
    expect(r).not.toEqual({ x: 80, y: -10, width: 40, height: 20 });
  });
});
