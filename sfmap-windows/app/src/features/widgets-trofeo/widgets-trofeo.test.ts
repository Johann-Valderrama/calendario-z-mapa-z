import { beforeAll, describe, expect, it } from "vitest";
import type { PuntoMrr } from "../cronista";
import { crearDateKit } from "../dia";
import { estadoVacio, type EstadoDia, type Lectura } from "../fuentes-dia";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import { pintarWidget } from "../widgets-dia";
import { activarWidgetTrofeo, avance, diasRestantes, PACTO_EJEMPLO, pintarCuerpoTrofeo, type Pacto } from ".";

const kit = crearDateKit("America/Bogota");
const ahora = new Date("2026-12-06T15:40:00Z");
const trofeo: Elemento = { id: "t", type: "shape", role: "widget", x: 0, y: 0, width: 790, height: 1124, opacity: 1, widget: { tipo: "trofeo" } };
const oro = temaClaro.tintes["ambar"]!.filo;

function ctxFalso() {
  const textos: [string, unknown][] = [];
  const obj: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(obj, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === "fillText") return (s: string) => { textos.push([s, o.fillStyle]); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 10 });
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, textos };
}

const conMrr = (mrr: Lectura<PuntoMrr[]>): EstadoDia => ({ ...estadoVacio(), mrr }) as EstadoDia;
const serie = (...v: number[]): PuntoMrr[] => v.map((mrr, i) => ({ dia: `2026-11-${String(10 + i).padStart(2, "0")}`, mrr, subs: 400 }));

function pintar(dia: EstadoDia, cuando = ahora, e = trofeo, pacto?: Pacto) {
  const { ctx, textos } = ctxFalso();
  pintarCuerpoTrofeo(ctx, e, temaClaro, { dia, kit, ahora: cuando }, pacto);
  return textos;
}
const solo = (t: [string, unknown][]) => t.map(([s]) => s);

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} rect() {} ellipse() {} moveTo() {} lineTo() {} arcTo() {} closePath() {} };
  }
});

describe("la configuracion de la meta", () => {
  it("el ejemplo trae los datos demo y las dos frases del original (DiaFuentes.swift:451-459, PintorWidget.swift:1100-1103)", () => {
    expect(PACTO_EJEMPLO).toEqual({
      meta: 10_000, base: 0, limite: { y: 2026, mo: 12, d: 31 },
      trofeo: "Tu siguiente meta · ejemplo", gatillo: "Configura tu objetivo y fecha",
      frases: ["Si no se pega el número, no hay máquina. No se re-litiga.", "El delta lo genera el negocio; jamás los ahorros."],
    });
  });
  it("las frases y los textos salen de la configuracion que se le pase", () => {
    const propio: Pacto = { ...PACTO_EJEMPLO, trofeo: "Mi meta", frases: ["Primera frase propia", "Segunda frase propia"] };
    const t = solo(pintar(conMrr({ valor: serie(5000, 6000), alDia: ahora }), ahora, trofeo, propio));
    expect(t).toContain("Mi meta");
    expect(t).toContain("Primera frase propia");
    expect(t).toContain("Segunda frase propia");
    expect(t).not.toContain(PACTO_EJEMPLO.frases[0]);
  });
  it("dias restantes y avance desde la base, acotado a 0..1", () => {
    expect(diasRestantes(PACTO_EJEMPLO, kit, ahora)).toBe(25);
    expect(diasRestantes(PACTO_EJEMPLO, kit, new Date("2027-01-04T15:40:00Z"))).toBe(-4);
    expect(avance(PACTO_EJEMPLO, 2500)).toBe(0.25);
    expect(avance({ ...PACTO_EJEMPLO, base: 2000 }, 1000)).toBe(0);
    expect(avance(PACTO_EJEMPLO, 12_000)).toBe(1);
  });
});

describe("trofeo sin dato del MRR", () => {
  it("sin lectura no pinta la barra en cero y la cabecera dice sin lectura", () => {
    const t = solo(pintar(estadoVacio()));
    expect(t).toContain("sin lectura");
    expect(t).toContain("sin lectura del MRR — la barra no se pinta en cero");
    expect(t.some((s) => s.startsWith("$") || s.endsWith("%"))).toBe(false);
  });
  it("el fallo se nombra recortado a 38 y la lectura vieja dice desde cuando (vara de 6 h)", () => {
    expect(solo(pintar(conMrr({ fallo: "sin credenciales de la nube" })))).toContain("sin dato · sin credenciales de la nube");
    expect(solo(pintar(conMrr({ valor: serie(5000), alDia: new Date(ahora.getTime() - 7 * 3_600_000) })))).toContain("sin dato desde 03:40");
    expect(solo(pintar(conMrr({ valor: serie(5000), alDia: new Date(ahora.getTime() - 5 * 3_600_000) })))).toContain("al día 05:40");
  });
});

describe("trofeo con dato", () => {
  it("cifra, meta, porcentaje, faltan, dias, frases, grafica y hoy", () => {
    const t = solo(pintar(conMrr({ valor: serie(6000, 7000, 8364), alDia: ahora })));
    expect(t.find((s) => /^\$8[.,]364$/.test(s))).toBeDefined();
    expect(t).toContain("de $10000");
    expect(t).toContain("84% desde la base del pacto (configurable)");
    expect(t.find((s) => /^\$1[.,]636$/.test(s))).toBeDefined();
    expect(t).toContain("25");
    expect(t).toContain(PACTO_EJEMPLO.frases[0]);
    expect(t).toContain(PACTO_EJEMPLO.frases[1]);
    expect(t).toContain("LA SUBIDA · Y LA PENDIENTE QUE FALTA");
    expect(t).toContain("$10000 · 2026-12-31");
    expect(t[t.length - 1]).toBe("hoy");
  });
  it("los ultimos 14 dias el contador va en oro, y pasado el limite dice SE ACABO", () => {
    const dia = conMrr({ valor: serie(8000), alDia: ahora });
    const color = (t: [string, unknown][], s: string) => t.find(([x]) => x === s)?.[1];
    expect(color(pintar(dia), "25")).not.toBe(oro);
    const urge = new Date("2026-12-20T15:40:00Z");
    expect(color(pintar(conMrr({ valor: serie(8000), alDia: urge }), urge), "11")).toBe(oro);
    const tarde = new Date("2027-01-04T15:40:00Z");
    expect(color(pintar(conMrr({ valor: serie(8000), alDia: tarde }), tarde), "SE ACABÓ")).toBe(oro);
  });
  it("pasada la meta: 100 % y faltan $0", () => {
    const t = solo(pintar(conMrr({ valor: serie(9000, 10_264), alDia: ahora })));
    expect(t).toContain("100% desde la base del pacto (configurable)");
    expect(t).toContain("$0");
  });
  it("una caja baja deja fuera las frases y la grafica", () => {
    const t = solo(pintar(conMrr({ valor: serie(8000), alDia: ahora }), ahora, { ...trofeo, height: 520 }));
    expect(t).not.toContain(PACTO_EJEMPLO.frases[0]);
    expect(t).not.toContain("hoy");
    expect(t).toContain("25");
  });
});

describe("registro", () => {
  it("activarWidgetTrofeo pinta el tipo trofeo por el despacho y se quita", () => {
    const quitar = activarWidgetTrofeo({ ...PACTO_EJEMPLO, trofeo: "Registrado" });
    const { ctx, textos } = ctxFalso();
    pintarWidget(ctx, trofeo, temaClaro, { dia: estadoVacio(), kit, ahora });
    expect(solo(textos)).toContain("Registrado");
    quitar();
    const otro = ctxFalso();
    pintarWidget(otro.ctx, trofeo, temaClaro, { dia: estadoVacio(), kit, ahora });
    expect(solo(otro.textos)).not.toContain("Registrado");
  });
});
