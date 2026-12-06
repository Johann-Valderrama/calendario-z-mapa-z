import { describe, expect, it } from "vitest";
import { Camara, factorRueda, parsearCombo, type EventoPuntero, type EventoRueda, type Lienzo } from "..";
import { atajosCamara } from "./atajos";
import { crearCursorMano } from "./cursor";
import { gestoCamara } from "./paneo";
import { ESCALA_PELLIZCO, PASO_ZOOM_TECLADO, esHerramientaMano, factorPellizco, factorTeclado, puntoDeZoomTeclado } from "./pasos";

function falso(opts: { espacio?: boolean; herramienta?: string; puntero?: { x: number; y: number } | null } = {}) {
  const camara = new Camara({ x: 100, y: 50, zoom: 2 }, 1000, 600);
  const l = {
    camara, herramienta: opts.herramienta ?? "seleccionar",
    puntero: opts.puntero === undefined ? null : opts.puntero === null ? null : { pantalla: opts.puntero, mundo: { x: 0, y: 0 } },
    teclaPulsada: (c: string) => c === "Space" && !!opts.espacio,
    encuadrado: 0, cursor: undefined as string | null | undefined,
    encuadrar() { this.encuadrado++; }, ponerCursor(c: string | null) { this.cursor = c; },
  };
  return l as typeof l & Lienzo;
}
const pulsar = (boton: number, x = 10, y = 10) => ({ tipo: "pulsar", boton, pantalla: { x, y } }) as EventoPuntero;
const rueda = (o: Partial<EventoRueda>) => ({ clase: "panear", dx: 0, dy: 0, factor: 1, pantalla: { x: 500, y: 300 }, ...o }) as EventoRueda;

describe("constantes y calculos puros", () => {
  it("paso de teclado: x1,1 y /1,1, inversos", () => {
    expect(PASO_ZOOM_TECLADO).toBe(1.1);
    expect(factorTeclado(1)).toBeCloseTo(1.1, 12);
    expect(factorTeclado(1) * factorTeclado(-1)).toBeCloseTo(1, 12);
  });
  it("pellizco exp(-dy/100): dy<0 acerca, simetrico, 0 no cambia", () => {
    expect(ESCALA_PELLIZCO).toBe(100);
    expect(factorPellizco(0)).toBe(1);
    expect(factorPellizco(-30)).toBeCloseTo(Math.exp(0.3), 12);
    expect(factorPellizco(30) * factorPellizco(-30)).toBeCloseTo(1, 12);
  });
  it("el zoom de teclado se centra en el puntero o, fuera, en el centro", () => {
    expect(puntoDeZoomTeclado({ x: 10, y: 20 }, 1000, 600)).toEqual({ x: 10, y: 20 });
    expect(puntoDeZoomTeclado(null, 1000, 600)).toEqual({ x: 500, y: 300 });
    expect(puntoDeZoomTeclado({ x: -1, y: 20 }, 1000, 600)).toEqual({ x: 500, y: 300 });
    expect(puntoDeZoomTeclado({ x: 10, y: 601 }, 1000, 600)).toEqual({ x: 500, y: 300 });
  });
  it("la herramienta Mano se reconoce por pan o mano", () => {
    expect(esHerramientaMano("pan")).toBe(true);
    expect(esHerramientaMano("mano")).toBe(true);
    expect(esHerramientaMano("seleccionar")).toBe(false);
  });
});

describe("gesto de camara", () => {
  const g = gestoCamara();
  it("prioridad 8000 (ARQUITECTURA §8)", () => expect(g.prioridad).toBe(8000));
  it("pulsar: izquierdo sin Espacio ni Mano no toma el puntero", () => {
    expect(g.pulsar!(pulsar(0), falso())).toBeNull();
    expect(g.pulsar!(pulsar(2), falso({ espacio: true }))).toBeNull();
  });
  it("pulsar: Espacio, herramienta Mano o boton del medio toman el puntero con cursor mano cerrada", () => {
    for (const [b, o] of [[0, { espacio: true }], [0, { herramienta: "pan" }], [0, { herramienta: "mano" }], [1, {}]] as const) {
      const c = g.pulsar!(pulsar(b), falso(o));
      expect(c?.cursor).toBe("grabbing");
    }
  });
  it("arrastrar mueve la camara delta/zoom con el contenido siguiendo al puntero", () => {
    const l = falso({ espacio: true });
    const c = g.pulsar!(pulsar(0, 100, 100), l)!;
    c.mover!({ pantalla: { x: 140, y: 80 } } as EventoPuntero, l);
    expect(l.camara.x).toBeCloseTo(100 - 40 / 2, 12);
    expect(l.camara.y).toBeCloseTo(50 + 20 / 2, 12);
    c.mover!({ pantalla: { x: 150, y: 80 } } as EventoPuntero, l);
    expect(l.camara.x).toBeCloseTo(100 - 50 / 2, 12);
  });
  it("rueda panear: mueve exactamente los px del delta (signo web) sin ganancia", () => {
    const l = falso();
    expect(g.rueda!(rueda({ dx: 30, dy: 70 }), l)).toBe(true);
    expect(l.camara.x).toBeCloseTo(100 + 30 / 2, 12);
    expect(l.camara.y).toBeCloseTo(50 + 70 / 2, 12);
  });
  it("rueda zoom y pellizco: dejan fijo el punto de mundo bajo el puntero y respetan [0,02 ; 20]", () => {
    for (const ev of [rueda({ clase: "zoom", factor: Math.exp(0.25) }), rueda({ clase: "pellizco", dy: -30, factor: factorPellizco(-30) })]) {
      const l = falso();
      const antes = l.camara.aMundo(ev.pantalla);
      g.rueda!(ev, l);
      const despues = l.camara.aMundo(ev.pantalla);
      expect(despues.x).toBeCloseTo(antes.x, 9);
      expect(despues.y).toBeCloseTo(antes.y, 9);
      expect(l.camara.zoom).toBeGreaterThan(2);
    }
    const l = falso();
    for (let i = 0; i < 200; i++) g.rueda!(rueda({ clase: "zoom", factor: 1.3 }), l);
    expect(l.camara.zoom).toBe(20);
    for (let i = 0; i < 400; i++) g.rueda!(rueda({ clase: "pellizco", dy: 100, factor: factorPellizco(100) }), l);
    expect(l.camara.zoom).toBe(0.02);
  });
  it("el pellizco usa el factor del evento, la unica fuente, y da el mismo que exp(-dy/100)", () => {
    const l = falso();
    g.rueda!(rueda({ clase: "pellizco", dy: -50, factor: 1.25 }), l);
    expect(l.camara.zoom).toBeCloseTo(2 * 1.25, 12);
    const m = falso();
    g.rueda!(rueda({ clase: "pellizco", dy: -50, factor: factorRueda("pellizco", -50) }), m);
    expect(m.camara.zoom).toBeCloseTo(2 * Math.exp(0.5), 12);
  });
});

describe("cursor de mano", () => {
  it("se pone con Espacio o herramienta Mano y se quita solo lo que puso el modulo", () => {
    const c = crearCursorMano();
    const l = falso();
    c.sincronizar(l, false);
    expect(l.cursor).toBeUndefined();
    c.sincronizar(l, true);
    expect(l.cursor).toBe("grab");
    c.sincronizar(l, false);
    expect(l.cursor).toBeNull();
    const m = falso({ herramienta: "pan" });
    c.sincronizar(m, false);
    expect(m.cursor).toBe("grab");
    m.herramienta = "seleccionar";
    c.sincronizar(m, false);
    expect(m.cursor).toBeNull();
    const n = falso({ herramienta: "mano" });
    c.sincronizar(n, true);
    c.sincronizar(n, false);
    expect(n.cursor).toBe("grab");
  });
});

describe("atajos de camara", () => {
  const por = Object.fromEntries(atajosCamara(crearCursorMano()).map((a) => [a.id, a]));
  it("prioridades de ARQUITECTURA §8", () => {
    expect([por["camara-espacio"].prioridad, por["camara-cien"].prioridad, por["camara-acercar"].prioridad, por["camara-alejar"].prioridad, por["camara-encuadrar"].prioridad])
      .toEqual([800, 700, 500, 500, 300]);
  });
  it("combos validos y distintos", () => {
    const todos = atajosCamara(crearCursorMano()).flatMap((a) => (Array.isArray(a.combo) ? a.combo : [a.combo]));
    expect(new Set(todos).size).toBe(todos.length);
    for (const c of todos) expect(parsearCombo(c).tecla.length).toBeGreaterThan(0);
    expect(parsearCombo("Ctrl++").tecla).toBe("+");
  });
  it("Ctrl+= acerca x1,1 en el puntero y Ctrl+- aleja /1,1; sin puntero, en el centro", () => {
    const l = falso({ puntero: { x: 200, y: 100 } });
    const antes = l.camara.aMundo({ x: 200, y: 100 });
    por["camara-acercar"].accion({} as never, l);
    expect(l.camara.zoom).toBeCloseTo(2.2, 12);
    por["camara-alejar"].accion({} as never, l);
    expect(l.camara.zoom).toBeCloseTo(2, 12);
    const despues = l.camara.aMundo({ x: 200, y: 100 });
    expect(despues.x).toBeCloseTo(antes.x, 9);
    const c = falso();
    const centro = c.camara.aMundo({ x: 500, y: 300 });
    por["camara-acercar"].accion({} as never, c);
    expect(c.camara.aMundo({ x: 500, y: 300 }).x).toBeCloseTo(centro.x, 9);
  });
  it("Ctrl+0 deja zoom 1 centrado en la vista; Shift+1 pide encuadrar; Espacio pone y quita la mano", () => {
    const l = falso();
    const centro = l.camara.aMundo({ x: 500, y: 300 });
    por["camara-cien"].accion({} as never, l);
    expect(l.camara.zoom).toBe(1);
    expect(l.camara.aMundo({ x: 500, y: 300 }).y).toBeCloseTo(centro.y, 9);
    por["camara-encuadrar"].accion({} as never, l);
    expect(l.encuadrado).toBe(1);
    por["camara-espacio"].accion({} as never, l);
    expect(l.cursor).toBe("grab");
    por["camara-espacio"].alSoltar!({} as never, l);
    expect(l.cursor).toBeNull();
  });
});
