import { beforeAll, describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import type { InfoPintado, Pintor } from "../lienzo";
import { rolDe, temaClaro, temaOscuro } from "../tema";
import { moverVolatil } from "../seleccion";
import { elegirVentana, ventanaElegida, ventanaEn } from "../sensores";
import { pintarFigura } from "../pintor-figura";
import { gestoVentanas, pintorFigura, pintorImagen } from ".";

function ctxFalso() {
  const llamadas: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(obj, k) {
      if (k in obj) return obj[k];
      if (k === "measureText") return () => ({ width: 10 });
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1 });
      return () => { llamadas.push(String(k)); };
    },
    set(obj, k, v) { obj[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, llamadas };
}

const info = { tema: temaClaro, zoom: 1, detalle: true, editando: false } as unknown as InfoPintado;
const figura = (extra: Record<string, unknown>): Elemento =>
  ({ id: "f", type: "shape", x: 0, y: 0, width: 200, height: 120, text: [{ kind: "title", lines: ["hola"] }], ...extra });

function baseQueAnota() {
  const vistos: Elemento[] = [];
  const base: Pintor = { capa: "contenido", pintar: (_c, e) => { vistos.push(e); } };
  return { base, vistos };
}

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} ellipse() {} moveTo() {} arcTo() {} closePath() {} };
  }
});

describe("pintor de roles", () => {
  it("un rol desconocido sigue cayendo a card: se pinta con la figura de siempre", () => {
    for (const t of [temaClaro, temaOscuro]) expect(rolDe(t, "no-existe")).toEqual(rolDe(t, "card"));
    const { base, vistos } = baseQueAnota();
    const e = figura({ role: "no-existe" });
    pintorFigura(base).pintar(ctxFalso().ctx, e, info);
    expect(vistos).toEqual([e]);
    expect(pintorFigura(base).capa).toBe("contenido");
  });
  it("sensor: la caja sin su texto, luego el contenido y despues el texto", () => {
    const { base, vistos } = baseQueAnota();
    pintorFigura(base).pintar(ctxFalso().ctx, figura({ role: "sensor", sensor: { etiqueta: "x" } }), info);
    expect(vistos.length).toBe(1);
    expect("text" in vistos[0]).toBe(false);
  });
  it("piel didactica: no pinta la caja del rol", () => {
    const { base, vistos } = baseQueAnota();
    pintorFigura(base).pintar(ctxFalso().ctx, figura({ role: "parrilla", parrilla: { celdas: ["a"] } }), info);
    expect(vistos).toEqual([]);
  });
  it("velo solo en imagenes con enlace de video y no en la mancha de lejos", () => {
    const { base } = baseQueAnota();
    const img = { id: "i", type: "image", x: 0, y: 0, width: 200, height: 120 };
    const veces = (e: Elemento, inf: InfoPintado) => { const c = ctxFalso(); pintorImagen(base).pintar(c.ctx, e, inf); return c.llamadas.filter((x) => x === "ellipse").length; };
    expect(veces({ ...img, link: "https://youtu.be/abc" }, info)).toBe(1);
    expect(veces({ ...img, link: "https://ejemplo.com" }, info)).toBe(0);
    expect(veces({ ...img, link: "https://youtu.be/abc" }, { ...info, zoom: 0.1 } as InfoPintado)).toBe(0);
    expect(veces({ ...img, link: "https://youtu.be/abc" }, { ...info, zoom: 0.1, detalle: false } as InfoPintado)).toBe(1);
  });
  it("el conmutador de ventana solo responde a Seleccionar sin Shift", () => {
    const banda = { id: "b", type: "frame", x: 0, y: 100, width: 900, height: 300, ventanas: true };
    let pintado = 0;
    const l = { herramienta: "seleccionar", elementos: [banda], redibujar: () => { pintado++; } };
    const ev = (x: number, y: number, shift = false) => ({ boton: 0, mods: { shift }, mundo: { x, y } });
    const pulsar = (e: unknown, lz: unknown) => gestoVentanas.pulsar!(e as never, lz as never);
    const elegida = ventanaEn(banda, { x: 700, y: 80 });
    expect(elegida).toBe("semana");
    elegirVentana("trimestre");
    expect(pulsar(ev(700, 80, true), l)).toBeNull();
    expect(ventanaElegida()).toBe("trimestre");
    expect(pulsar(ev(700, 80), { ...l, herramienta: "lapiz" })).toBeNull();
    expect(ventanaElegida()).toBe("trimestre");
    expect(pulsar(ev(100, 80), l)).toBeNull();
    expect(ventanaElegida()).toBe("trimestre");
    expect(pintado).toBe(0);
    expect(pulsar(ev(700, 80), l)).not.toBeNull();
    expect(pintado).toBe(1);
    expect(ventanaElegida()).toBe("semana");
  });
  it("rol tapa: sin trazo ni figura fantasma, y se arrastra como cualquier figura", () => {
    const tapa = figura({ role: "tapa" });
    const { ctx, llamadas } = ctxFalso();
    pintarFigura(ctx, tapa, info);
    expect(llamadas).toContain("fill");
    expect(llamadas).not.toContain("stroke");
    const els = [tapa, figura({ id: "g", role: "card", x: 500 })];
    let salida: Elemento[] = [];
    const l = { volatil: (f: (e: Elemento[]) => Elemento[]) => { salida = f(els); } };
    const movidos = moverVolatil(l as never, new Set(["f"]), 30, 40, false);
    expect([...movidos]).toEqual(["f"]);
    expect([salida[0].x, salida[0].y, salida[1].x]).toEqual([30, 40, 500]);
  });
});
