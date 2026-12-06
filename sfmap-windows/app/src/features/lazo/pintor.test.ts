import { beforeAll, describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import { arrancar, avanzar, centros, nuevoVivo, puntoPulso, radio, zonaGrafo, zonaRiel } from "./lazo";
import { mensaje, pintarLazo, rotuloCorrer, rotuloCurva, rotuloRegreso } from "./pintor";

const lazo: Elemento = { id: "z1", type: "shape", x: 20, y: 20, width: 1000, height: 420, mecanismo: { tipo: "lazo", valor: 0.78 } };

function correr(ref: number, regreso: boolean, pasos: number) {
  const v = nuevoVivo(ref);
  v.regreso = regreso;
  arrancar(v);
  for (let i = 0; i < pasos; i++) avanzar(v, 1 / 60);
  return v;
}

function ctxFalso() {
  const textos: { s: string; color: unknown }[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(obj, k) {
      if (k in obj) return obj[k];
      if (k === "measureText") return () => ({ width: 10 });
      if (k === "fillText") return (s: string) => { textos.push({ s, color: obj.fillStyle }); };
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => {};
    },
    set(obj, k, v) { obj[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, textos };
}

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} ellipse() {} moveTo() {} arcTo() {} closePath() {} };
  }
});

describe("geometria del cuerpo (Lazo.swift:88-130)", () => {
  it("zona del grafo, riel, radio y los 5 centros en un renglon", () => {
    expect(zonaGrafo(lazo)).toEqual({ x: 44, y: 42, width: 616, height: 280 });
    expect(zonaRiel(lazo)).toEqual({ x: 720, y: 50, width: 70, height: 264 });
    expect(radio(lazo)).toBeCloseTo(616 / 12, 9);
    const c = centros(lazo), r = radio(lazo);
    expect(c).toHaveLength(5);
    expect(c[0].x).toBeCloseTo(44 + r + 10, 9);
    expect(c[4].x).toBeCloseTo(660 - r - 10, 9);
    for (const p of c) expect(p.y).toBeCloseTo(42 + 280 * 0.42, 9);
  });
  it("el pulso va de borde a borde en los tramos rectos y por la curva de abajo en el regreso", () => {
    const c = centros(lazo), r = radio(lazo);
    expect(puntoPulso(lazo, 0, 0)).toEqual({ x: c[0].x + r, y: c[0].y });
    expect(puntoPulso(lazo, 4, 1)).toEqual({ x: c[4].x - r, y: c[4].y });
    const ini = puntoPulso(lazo, 3, 0), fin = puntoPulso(lazo, 3, 1), medio = puntoPulso(lazo, 3, 0.5);
    expect(ini).toEqual({ x: c[3].x, y: c[3].y + r });
    expect(fin).toEqual({ x: c[1].x, y: c[1].y + r });
    expect(medio.y).toBeCloseTo(c[3].y + r + r * 1.1, 9);
  });
});

describe("textos del cuerpo (Lazo.swift:192, 220-232, 270-274)", () => {
  it("quieto, corriendo, comparando y cada veredicto", () => {
    expect(mensaje(nuevoVivo(0.78))).toBe("mapa (quieto) · pulsa CORRER");
    expect(mensaje(correr(0.78, true, 15))).toBe("");
    expect(mensaje(correr(0.78, true, 117))).toBe("error = 49 → REGRESA");
    expect(mensaje(correr(0.78, false, 105))).toBe("error = 49 → …no hay por dónde regresar");
    expect(mensaje(correr(0.78, true, 600))).toBe("los nodos no cambiaron; lo que corrió por ellos, sí · 4 vueltas");
    expect(mensaje(correr(0.2, true, 600))).toBe("los nodos no cambiaron; lo que corrió por ellos, sí · 1 vuelta");
    expect(mensaje(correr(0.78, false, 600))).toBe("mismos nodos, una flecha menos: entregó lo que salió, no lo que se pidió");
  });
  it("botones y rotulo de la curva", () => {
    const v = nuevoVivo();
    expect([rotuloCorrer(v), rotuloRegreso(v), rotuloCurva(v)]).toEqual(["▶ CORRER", "flecha de regreso: SÍ", "la flecha de REGRESO · sin ella no hay ciclo"]);
    v.regreso = false; v.corriendo = true;
    expect([rotuloCorrer(v), rotuloRegreso(v), rotuloCurva(v)]).toEqual(["corriendo…", "flecha de regreso: NO", "sin flecha de regreso · esto es un DAG"]);
  });
});

describe("pintarLazo (Lazo.swift:158-295)", () => {
  const tonos = { tenue: "#f0eaff", medio: "#6a35b8", fuerte: "#8c27f1" };
  it("la referencia es la del dial y el veredicto sale en verde o en rojo", () => {
    const llego = correr(0.78, true, 600);
    const { ctx, textos } = ctxFalso();
    pintarLazo(ctx, lazo, temaClaro, llego, 0.78, tonos, 1);
    const verde = temaClaro.tintes.verde.filo, rojo = temaClaro.tintes.rojo.filo;
    for (const n of ["ENTRADA", "HACER", "MEDIR", "COMPARAR", "ENTREGAR", "REFERENCIA", "78", "80", "LLEGÓ", "reiniciar"]) {
      expect(textos.map((t) => t.s)).toContain(n);
    }
    expect(textos.find((t) => t.s === "LLEGÓ")?.color).toBe(verde);
    const sin = correr(0.78, false, 600);
    const b = ctxFalso();
    pintarLazo(b.ctx, lazo, temaClaro, sin, 0.5, tonos, 1);
    expect(sin.referencia).toBe(0.5);
    expect(b.textos.find((t) => t.s === "ENTREGÓ SIN LLEGAR")?.color).toBe(rojo);
  });
  it("sin estado vivo (exportar) pinta el lazo quieto con la referencia del valor", () => {
    const { ctx, textos } = ctxFalso();
    pintarLazo(ctx, lazo, temaClaro, undefined, 0.35, tonos, 1);
    expect(textos.map((t) => t.s)).toEqual(expect.arrayContaining(["mapa (quieto) · pulsa CORRER", "35", "12", "23", "—", "▶ CORRER"]));
  });
});
