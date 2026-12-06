import { beforeAll, describe, expect, it } from "vitest";
import type { Elemento, JsonObjeto } from "../modelo";
import { temaClaro, temaOscuro } from "../tema";
import {
  chipsDeVentana, diaCorto, elegirVentana, escalaY, forzarVentana, lectura, marcaDe, marcasX, pintarMarcaDestino, pintarSensor, pintarVeloVideo,
  pintarVentanasDeSeccion, rotuloY, ventanaElegida, ventanaEn,
} from ".";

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

const sensor = (s: JsonObjeto): Elemento => ({ id: "s", type: "shape", role: "sensor", x: 0, y: 0, width: 260, height: 160, sensor: s });

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} ellipse() {} moveTo() {} arcTo() {} closePath() {} };
  }
});

describe("ejes (Ejes.swift)", () => {
  it("escala Y en numeros redondos sin forzar el cero", () => {
    expect(escalaY([8200, 8700, 9400])).toEqual({ lo: 8000, hi: 9500, paso: 500, marcas: [8000, 8500, 9000, 9500] });
    const plana = escalaY([5, 5, 5], 3);
    expect(plana.lo).toBeLessThan(5);
    expect(plana.hi).toBeGreaterThan(5);
  });
  it("rotulos de Y con los decimales del paso y abreviados desde 10.000", () => {
    expect(rotuloY(12400, 500, true)).toBe("$12.4k");
    expect(rotuloY(150000, 50000, false)).toBe("150k");
    expect(rotuloY(0.5, 0.25, false)).toBe("0.5");
    expect(rotuloY(0.05, 0.05, false)).toBe("0.05");
    expect(rotuloY(-3, 1, false)).toBe("−3");
  });
  it("eje X: un dia por marca en 7D, cinco en 30D, extremos siempre", () => {
    const f7 = Array.from({ length: 7 }, (_, i) => `2026-08-${String(18 + i).padStart(2, "0")}`);
    expect(marcasX(f7, 7, 600).map((m) => m.rotulo)).toEqual(["18 ago", "19 ago", "20 ago", "21 ago", "22 ago", "23 ago", "24 ago"]);
    const f30 = Array.from({ length: 30 }, (_, i) => `2026-08-${String(1 + i).padStart(2, "0")}`);
    expect(marcasX(f30, 30, 600).map((m) => m.indice)).toEqual([0, 7, 15, 22, 29]);
    expect(marcasX(f7, 7, 100).length).toBe(2);
    expect(diaCorto("2026-13-01")).toBeNull();
    expect(diaCorto("2026-01-05")).toBe("5 ene");
  });
});

describe("lectura y pintado del sensor (PintorSensor.swift:46-153)", () => {
  it("sin valor no es cero: pinta 'sin dato' y nunca un 0", () => {
    const casos: JsonObjeto[] = [{ etiqueta: "MRR" }, { etiqueta: "MRR", valor: "" }, { etiqueta: "MRR", valor: null }];
    for (const s of casos) {
      expect(lectura(sensor(s))?.valor).toBeNull();
      const { ctx, textos } = ctxFalso();
      pintarSensor(ctx, sensor({ ...s, delta: "+3%", tendencia: [1, 2] }), temaClaro);
      expect(textos).toContain("sin dato");
      expect(textos).not.toContain("0");
      expect(textos).not.toContain("+3%");
    }
  });
  it("la ventana elegida manda en lo suyo y hereda etiqueta, meta y polaridad", () => {
    const s = sensor({
      etiqueta: "Churn", meta: "meta 2%", polaridad: -1, valor: "3%",
      ventanas: { 30: { valor: "4%", tendencia: [1, 2, 3] } },
    });
    elegirVentana("semana");
    expect(lectura(s)?.valor).toBe("3%");
    elegirVentana("mes");
    const l = lectura(s)!;
    expect([l.valor, l.etiqueta, l.meta, l.polaridad, l.tendencia]).toEqual(["4%", "Churn", "meta 2%", -1, [1, 2, 3]]);
    elegirVentana("semana");
  });
  it("con dato pinta etiqueta en mayusculas, cifra, delta, pie y meta", () => {
    const { ctx, textos } = ctxFalso();
    pintarSensor(ctx, sensor({ etiqueta: "mrr", valor: "$12,400", delta: "-1.3%", signo: -1, pie: "ayer", meta: "meta $15k",
      tendencia: [12000, 12600, 12400], fechas: ["2026-08-22", "2026-08-23", "2026-08-24"] }), temaOscuro);
    for (const t of ["MRR", "$12,400", "-1.3%", "ayer", "meta $15k", "22 ago", "24 ago"]) expect(textos).toContain(t);
  });
  it("un elemento sin objeto sensor no pinta nada", () => {
    const { ctx, llamadas } = ctxFalso();
    pintarSensor(ctx, { id: "x", type: "shape", role: "sensor", x: 0, y: 0, width: 10, height: 10 }, temaClaro);
    expect(llamadas).toEqual([]);
  });
});

describe("conmutador de ventana (PintorWidget.swift:305-335)", () => {
  const banda = { id: "b", type: "frame", x: 100, y: 200, width: 900, height: 300, ventanas: true };
  it("tres chips de 62x30 pegados al borde derecho, sobre el borde", () => {
    const c = chipsDeVentana(banda);
    expect(c.map((k) => [k.ventana, k.x, k.y, k.width, k.height])).toEqual([
      ["semana", 100 + 900 - 26 - 202, 166, 62, 30], ["mes", 842, 166, 62, 30], ["trimestre", 912, 166, 62, 30],
    ]);
    expect(chipsDeVentana({ ...banda, ventanas: false })).toEqual([]);
    expect(chipsDeVentana({ ...banda, type: "shape" })).toEqual([]);
  });
  it("el clic en un chip elige la ventana (con 3 px de holgura) y pinta los tres rotulos", () => {
    expect(ventanaEn(banda, { x: 842 - 2, y: 180 })).toBe("mes");
    expect(ventanaEn(banda, { x: 500, y: 180 })).toBeNull();
    elegirVentana("trimestre");
    expect(ventanaElegida()).toBe("trimestre");
    const { ctx, textos } = ctxFalso();
    pintarVentanasDeSeccion(ctx, banda, temaClaro);
    expect(textos).toEqual(["7D", "30D", "90D"]);
    elegirVentana("semana");
  });
  it("--ventana fuerza la ventana solo en esta corrida, sin guardar la preferencia (main.swift:2245-2251)", () => {
    elegirVentana("semana");
    forzarVentana("trimestre");
    expect(ventanaElegida()).toBe("trimestre");
    expect(lectura(sensor({ valor: "1", ventanas: { 90: { valor: "90d" } } }))?.valor).toBe("90d");
    forzarVentana(null);
    expect(ventanaElegida()).toBe("semana");
  });
});

describe("marca de destino (PintorSensor.swift:300-406)", () => {
  it("una marca por destino; elemento enlazado = pagina", () => {
    const tipos = ["documento", "pagina", "elemento", "video", "web", "app"] as const;
    expect(tipos.map((tipo) => marcaDe({ tipo }))).toEqual(["documento", "pagina", "pagina", "video", "web", "app"]);
    expect(marcaDe(null)).toBeNull();
  });
  it("se oculta en una imagen 'abre al clic' de menos de 90 px en pantalla", () => {
    const img = { id: "i", type: "image", x: 0, y: 0, width: 300, height: 200, link: "https://a.b", openOnClick: true };
    const a = ctxFalso();
    pintarMarcaDestino(a.ctx, img, "web", 0.25, temaClaro);
    expect(a.llamadas).toEqual([]);
    const b = ctxFalso();
    pintarMarcaDestino(b.ctx, img, "web", 1, temaClaro);
    expect(b.llamadas).toContain("arc");
  });
});

describe("velo de video (PintorSensor.swift:411-430)", () => {
  function espia() {
    const orden: unknown[][] = [];
    const ctx = {
      set globalAlpha(v: number) { orden.push(["globalAlpha", v]); },
      set fillStyle(v: string) { orden.push(["fillStyle", v]); },
      save: () => orden.push(["save"]),
      restore: () => orden.push(["restore"]),
      beginPath: () => orden.push(["beginPath"]),
      closePath: () => orden.push(["closePath"]),
      fill: () => orden.push(["fill"]),
      ellipse: (...a: number[]) => orden.push(["ellipse", ...a]),
      moveTo: (...a: number[]) => orden.push(["moveTo", ...a]),
      lineTo: (...a: number[]) => orden.push(["lineTo", ...a]),
    } as unknown as CanvasRenderingContext2D;
    return { ctx, orden };
  }
  const imagen = (w: number, h: number, opacity?: number): Elemento => ({ id: "i", type: "image", x: 100, y: 50, width: w, height: h, ...(opacity === undefined ? {} : { opacity }) });

  it("disco negro alfa 0.55 de radio min(min(w,h)*0.16, 26/zoom), alfa total opacidad*0.92 y triangulo blanco", () => {
    const { ctx, orden } = espia();
    pintarVeloVideo(ctx, imagen(400, 300, 0.5), 2);
    const rad = 13, cx = 300, cy = 200, s = rad * 0.46;
    expect(orden).toEqual([
      ["save"], ["globalAlpha", 0.5 * 0.92], ["fillStyle", "rgba(0,0,0,0.55)"], ["beginPath"],
      ["ellipse", cx, cy, rad, rad, 0, 0, Math.PI * 2], ["fill"],
      ["beginPath"], ["moveTo", cx - s * 0.6, cy - s], ["lineTo", cx + s, cy], ["lineTo", cx - s * 0.6, cy + s], ["closePath"],
      ["fillStyle", "#ffffff"], ["fill"], ["restore"],
    ]);
  });
  it("en una imagen pequena manda el 16% del lado menor, y sin opacidad el alfa es 0.92", () => {
    const { ctx, orden } = espia();
    pintarVeloVideo(ctx, imagen(100, 80), 1);
    expect(orden).toContainEqual(["ellipse", 150, 90, 80 * 0.16, 80 * 0.16, 0, 0, Math.PI * 2]);
    expect(orden).toContainEqual(["globalAlpha", 0.92]);
  });
});
