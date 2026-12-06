import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { Lienzo } from "../lienzo";
import { lazoVivo } from "../lazo";
import { parse, serialize, validarEnvoltorio, type Elemento } from "../modelo";
import { escalaY, marcasX, rotuloY } from "../sensores";
import {
  aPlano, formato, inicial, limpiar, moverDial, piezas, plano, puntoEn, puntos, riel, senalar, senaladoDe, valorEn,
  zonaDial, poner, valor,
} from ".";

const engranes = (v = 0.35): Elemento => ({
  id: "m1", type: "shape", shape: "rect", role: "card", tint: "morado", x: 20, y: 20, width: 360, height: 220,
  mecanismo: {
    tipo: "engranes", valor: v, rotulo: "velocidad",
    piezas: [{ radio: 1.0, dientes: 18, rotulo: "motriz" }, { radio: 0.55, dientes: 9, rotulo: "rápido" }],
  },
});

const grafica = (): Elemento => ({
  id: "g1", type: "shape", tint: "ambar", x: 0, y: 0, width: 1000, height: 700,
  mecanismo: {
    tipo: "grafica", unidad: "", x0: 2020, x1: 2026, y1: 16,
    marcasY: [{ v: 1, t: "1 hora" }, { v: 8, t: "8 horas" }],
    puntos: [{ x: 2020, y: 0, rotulo: "A" }, { x: 2023, y: 8, rotulo: "B" }, { x: 2026, y: 16, rotulo: "C" }],
  },
});

beforeEach(() => limpiar());

describe("lectura y dial (MecanismoTests.swift)", () => {
  it("el valor inicial se acota a 0..1 y por defecto es 0,35", () => {
    expect(inicial(engranes(0.7))).toBeCloseTo(0.7, 3);
    expect(inicial(engranes(9))).toBe(1);
    expect(inicial(engranes(-3))).toBe(0);
    expect(inicial({ ...engranes(), mecanismo: { tipo: "engranes" } })).toBeCloseTo(0.35, 3);
  });

  it("de la x del puntero al valor, acotado", () => {
    const e = engranes(), r = riel(e), midY = r.y + r.height / 2;
    expect(valorEn(e, { x: r.x, y: midY })).toBeCloseTo(0, 3);
    expect(valorEn(e, { x: r.x + r.width, y: midY })).toBeCloseTo(1, 3);
    expect(valorEn(e, { x: r.x + r.width / 2, y: midY })).toBeCloseTo(0.5, 3);
    expect(valorEn(e, { x: r.x - 500, y: midY })).toBe(0);
  });

  it("la zona del dial contiene el riel y es mas alta", () => {
    const e = engranes(), r = riel(e), z = zonaDial(e);
    expect(z.x <= r.x && z.y <= r.y && z.x + z.width >= r.x + r.width).toBe(true);
    expect(z.height).toBeGreaterThan(r.height);
    expect(r.x).toBeCloseTo(156.8, 9);
    expect(r.y).toBe(192);
    expect(r.width).toBeCloseTo(194.4, 9);
    expect(r.height).toBe(22);
  });

  it("sin piezas hay un tren por defecto de mayor a menor", () => {
    const rs = piezas({ id: "m2", type: "shape", x: 0, y: 0, width: 300, height: 200, mecanismo: { tipo: "engranes" } }).map((p) => p.radio);
    expect(rs.length).toBeGreaterThanOrEqual(2);
    expect(rs).toEqual([...rs].sort((a, b) => b - a));
  });

  it("en un lazo el dial mueve la referencia", () => {
    const l = { redibujar: () => undefined } as unknown as Lienzo;
    const e: Elemento = { id: "z1", type: "shape", x: 0, y: 0, width: 800, height: 420, mecanismo: { tipo: "lazo" } };
    const r = riel(e);
    moverDial(l, e, { x: r.x + r.width * 0.6, y: r.y });
    expect(lazoVivo(l, e).referencia).toBeCloseTo(0.6, 9);
    expect(valor(e)).toBeCloseTo(0.6, 9);
  });

  it("el valor vivo no toca el elemento", () => {
    const e = engranes();
    const antes = JSON.stringify(e);
    poner("m1", 0.8);
    expect(valor(e)).toBeCloseTo(0.8, 6);
    poner("m1", 4);
    expect(valor(e)).toBe(1);
    expect(JSON.stringify(e)).toBe(antes);
  });
});

describe("grafica", () => {
  it("cada punto cae donde dice el dato", () => {
    const e = grafica(), r = plano(e), ps = puntos(e);
    expect(aPlano(e, ps[0])).toEqual({ x: r.x, y: r.y + r.height });
    expect(aPlano(e, ps[2])).toEqual({ x: r.x + r.width, y: r.y });
    expect(aPlano(e, ps[1]).x).toBeCloseTo(r.x + r.width / 2, 6);
    expect(aPlano(e, ps[1]).y).toBeCloseTo(r.y + r.height / 2, 6);
  });

  it("el puntero encuentra el punto que se ve", () => {
    const e = grafica();
    puntos(e).forEach((p, i) => expect(puntoEn(e, aPlano(e, p))).toBe(i));
    expect(puntoEn(e, { x: 5000, y: 5000 })).toBeNull();
  });

  it("el senalado va y vuelve y solo avisa si cambia", () => {
    const e = grafica();
    expect(senaladoDe(e)).toBeNull();
    expect(senalar("g1", 2)).toBe(true);
    expect(senaladoDe(e)).toBe(2);
    expect(senalar("g1", 2)).toBe(false);
    expect(senalar(null, null)).toBe(true);
    expect(senaladoDe(e)).toBeNull();
  });

  it("formato de horas como el original", () => {
    expect(formato(0.5)).toBe("30 min");
    expect(formato(0.25)).toBe("15 min");
    expect(formato(12)).toBe("12 h");
    expect(formato(1.5)).toBe("1.5 h");
    expect(formato(2.25)).toBe("2.2 h");
    expect(formato(2.75)).toBe("2.8 h");
  });
});

describe("campos del mecanismo: ida y vuelta por el modelo", () => {
  it("parse, serialize y parse dejan el mecanismo identico y el validador lo acepta", () => {
    const texto = readFileSync(new URL("../../../../datos-ejemplo/grafica.sfmap", import.meta.url), "utf8");
    const crudo = JSON.parse(texto);
    expect(validarEnvoltorio(crudo)).toEqual({ ok: true });
    const otra = parse(serialize(parse(texto)));
    const original = crudo.document.elements as Elemento[];
    const vuelta = otra.document.elements as Elemento[];
    expect(vuelta.map((e) => e.mecanismo)).toEqual(original.map((e) => e.mecanismo));
    expect(validarEnvoltorio(JSON.parse(serialize(otra)))).toEqual({ ok: true });
  });
});

interface CasoEjes {
  serie: string; valores: number[]; marcasDeseadas: number; lo: number; hi: number; paso: number; marcas: number[];
  rotulos: string[]; rotulosMoneda: string[]; fechas: string[]; marcasX: Record<string, { indice: number; rotulo: string }[]>;
}
const ejes = JSON.parse(readFileSync(new URL("./ejes-10-series.json", import.meta.url), "utf8")) as { locale: string; casos: CasoEjes[] };

describe("ejes de graficas contra Ejes.swift (10 series, locale del original en_CO)", () => {
  it("son 10 series con 3 y 4 marcas deseadas", () => {
    expect(new Set(ejes.casos.map((c) => c.serie)).size).toBe(10);
    expect(ejes.casos.length).toBe(20);
  });
  for (const c of ejes.casos) {
    it(`${c.serie} (${c.marcasDeseadas} marcas)`, () => {
      const e = escalaY(c.valores, c.marcasDeseadas);
      expect(e.paso).toBeCloseTo(c.paso, 9);
      expect(e.lo).toBeCloseTo(c.lo, 9);
      expect(e.hi).toBeCloseTo(c.hi, 9);
      expect(e.marcas.length).toBe(c.marcas.length);
      e.marcas.forEach((m, i) => expect(m).toBeCloseTo(c.marcas[i], 9));
      const sinMiles = (s: string) => s.replace(/(\d)[.,](\d{3})(?!\d)/g, "$1$2");
      expect(e.marcas.map((m) => sinMiles(rotuloY(m, e.paso, false)))).toEqual(c.rotulos.map(sinMiles));
      expect(e.marcas.map((m) => sinMiles(rotuloY(m, e.paso, true)))).toEqual(c.rotulosMoneda.map(sinMiles));
      for (const [ancho, esperadas] of Object.entries(c.marcasX)) {
        expect(marcasX(c.fechas, c.valores.length, Number(ancho))).toEqual(esperadas);
      }
    });
  }
});
