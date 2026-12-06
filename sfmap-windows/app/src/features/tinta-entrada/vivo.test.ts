import { afterEach, describe, expect, it, vi } from "vitest";
import { listarGestos, listarSuperposiciones, registrarHerramienta, type Captura, type EventoPuntero, type Lienzo } from "../lienzo";
import { SUPERPOSICION_TINTA_EN_VIVO } from "../herramientas";
import { activarTintaEnVivo } from "../herramientas/tinta-captura";
import type { Elemento } from "../modelo";
import { forzarPlataforma } from "../plataforma";

let llamadas: unknown[][] = [];
let responder: (...a: unknown[]) => Promise<unknown> = async () => undefined;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...a: unknown[]) => { llamadas.push(a); return responder(...a); },
}));

const { colorRgba, tintaViva } = await import("./vivo");

const captura: Captura = { mover() {}, soltar() {} };
const quitar: (() => void)[] = [];
afterEach(() => {
  for (const q of quitar.splice(0)) q();
  forzarPlataforma(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  llamadas = [];
  responder = async () => undefined;
});

function lienzoFalso(herramienta: string) {
  const oyentes = new Map<string, ((h?: string) => void)[]>();
  const emitir = (ev: string, h?: string) => { for (const f of oyentes.get(ev) ?? []) f(h); };
  const hechos: string[] = [];
  let elementos: Elemento[] = [];
  const l = {
    herramienta, tema: undefined, zSiguiente: 1,
    camara: { x: 10, y: 20, zoom: 2, ancho: 800, alto: 600 },
    canvas: { getBoundingClientRect: () => ({ left: 48, top: 30 }) },
    seleccion: { limpiar() {} },
    on: (ev: string, f: (h?: string) => void) => {
      oyentes.set(ev, [...(oyentes.get(ev) ?? []), f]);
      return () => oyentes.set(ev, (oyentes.get(ev) ?? []).filter((g) => g !== f));
    },
    abrirGesto: () => hechos.push("abrir"),
    cerrarGesto: (e: string) => { hechos.push(`cerrar:${e}`); return true; },
    editar: (_e: string, f: (els: readonly Elemento[]) => Elemento[]) => { elementos = f(elementos); },
  };
  const cambiar = (h: string) => { l.herramienta = h; emitir("herramienta", h); };
  const mover = (x: number) => { l.camara.x = x; emitir("camara"); };
  const cambiarTema = (t: unknown) => { l.tema = t as undefined; emitir("tema"); };
  return { l: l as unknown as Lienzo, hechos, elementos: () => elementos, cambiar, mover, cambiarTema };
}

function preparar(herramienta: string) {
  quitar.push(registrarHerramienta({ id: "pen", nombre: "Lápiz", pulsar: (ev) => (ev.boton === 0 ? captura : null) }));
  quitar.push(registrarHerramienta({ id: "highlighter", nombre: "Marcador", pulsar: (ev) => (ev.boton === 0 ? captura : null) }));
  quitar.push(registrarHerramienta({ id: "rect", nombre: "Rectángulo", pulsar: () => captura }));
  const f = lienzoFalso(herramienta);
  quitar.push(tintaViva(f.l));
  const g = listarGestos().find((x) => x.id === "tinta-entrada:vivo")!;
  return { ...f, pulsar: (boton = 0) => g.pulsar!({ boton } as EventoPuntero, f.l) };
}

const enTauri = () => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { __TAURI_INTERNALS__: {} }));
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => { f(); return 0; });
};

describe("tinta en vivo del Mac (11b), via web", () => {
  it("en Mac, lapiz y marcador devuelven la captura de su herramienta con la capa viva", () => {
    forzarPlataforma("mac");
    for (const h of ["pen", "highlighter"]) {
      const c = preparar(h).pulsar();
      expect(c).toMatchObject({ vivo: SUPERPOSICION_TINTA_EN_VIVO });
      expect(c?.mover).toBe(captura.mover);
      for (const q of quitar.splice(0)) q();
    }
  });
  it("el id de la capa viva es el de la superposicion que registra la herramienta de tinta", () => {
    quitar.push(activarTintaEnVivo());
    expect(listarSuperposiciones().map((s) => s.id)).toContain(SUPERPOSICION_TINTA_EN_VIVO);
  });
  it("lo que la herramienta rechaza sigue rechazado (boton derecho)", () => {
    forzarPlataforma("mac");
    expect(preparar("pen").pulsar(2)).toBeNull();
  });
  it("en Windows y con otras herramientas no toma el puntero: decide la herramienta como siempre", () => {
    forzarPlataforma("windows");
    expect(preparar("pen").pulsar()).toBeNull();
    for (const q of quitar.splice(0)) q();
    forzarPlataforma("mac");
    expect(preparar("rect").pulsar()).toBeNull();
  });
  it("va despues de todos los gestos que ya existian (el menor es 5000) y antes de la herramienta", () => {
    preparar("pen");
    expect(listarGestos().find((x) => x.id === "tinta-entrada:vivo")!.prioridad).toBe(1);
  });
  it("sin Tauri no llama al lado nativo", () => {
    forzarPlataforma("mac");
    preparar("pen").pulsar();
    expect(llamadas).toEqual([]);
  });
});

describe("tinta en vivo del Mac (11b), via nativa", () => {
  it("deja armado el trazo de lapiz o marcador con la camara vigente, y lo desarma con otra herramienta y al quitar", () => {
    forzarPlataforma("mac");
    enTauri();
    const p = preparar("pen");
    p.cambiar("rect");
    p.cambiar("highlighter");
    p.mover(99);
    for (const q of quitar.splice(0)) q();
    expect(llamadas.every((c) => c[0] === "tinta_mac_armar")).toBe(true);
    const t = llamadas.map((c) => (c[1] as { trazo: { marcador: boolean; camara: { x: number } } | null }).trazo);
    expect(t.map((x) => x && [x.marcador, x.camara.x])).toEqual([[false, 10], null, [true, 10], [true, 99], null]);
  });

  it("un pulsar que no llega a la tinta (otro elemento, otro gesto) rechaza el trazo nativo; uno que llega, no", () => {
    vi.useFakeTimers();
    forzarPlataforma("mac");
    enTauri();
    const p = preparar("pen");
    llamadas = [];
    window.dispatchEvent(new Event("pointerdown"));
    vi.runAllTimers();
    p.pulsar();
    window.dispatchEvent(new Event("pointerdown"));
    vi.runAllTimers();
    vi.useRealTimers();
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_rechazar", "tinta_mac_confirmar"]);
  });

  it("el rechazo escucha en captura y decide despues del despacho, cuando el lienzo ya marco el suyo", () => {
    vi.useFakeTimers();
    forzarPlataforma("mac");
    enTauri();
    const captura = vi.spyOn(window, "addEventListener");
    const p = preparar("pen");
    expect(captura.mock.calls.filter((c) => c[0] === "pointerdown").map((c) => c[2])).toEqual([true]);
    llamadas = [];
    const alPulsar = captura.mock.calls.find((c) => c[0] === "pointerdown")![1] as () => void;
    alPulsar();
    p.pulsar();
    vi.runAllTimers();
    vi.useRealTimers();
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_confirmar"]);
  });

  it("agrupa el rearmado por cuadro: varios cambios de camara en un cuadro son un solo armar con la camara vigente", () => {
    forzarPlataforma("mac");
    enTauri();
    const cola: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => cola.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => { cola.length = 0; });
    const p = preparar("pen");
    llamadas = [];
    for (const x of [11, 12, 13, 14, 15]) p.mover(x);
    expect(llamadas).toEqual([]);
    for (const f of cola.splice(0)) f();
    expect(llamadas.map((c) => c[0])).toEqual(["tinta_mac_armar"]);
    expect((llamadas[0][1] as { trazo: { camara: { x: number } } }).trazo.camara.x).toBe(15);
    p.mover(16);
    for (const f of cola.splice(0)) f();
    expect(llamadas.map((c) => c[0])).toEqual(["tinta_mac_armar", "tinta_mac_armar"]);
  });

  it("al quitar la tinta viva se cancela el rearmado pendiente y no vuelve a armar", () => {
    forzarPlataforma("mac");
    enTauri();
    const cola: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => cola.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => { cola.length = 0; });
    const p = preparar("pen");
    p.mover(50);
    llamadas = [];
    for (const q of quitar.splice(0)) q();
    for (const f of cola.splice(0)) f();
    expect(llamadas.map((c) => [c[0], (c[1] as { trazo: unknown }).trazo])).toEqual([["tinta_mac_armar", null]]);
  });

  it("un cambio de tema rearma la capa con el color del tema nuevo", () => {
    forzarPlataforma("mac");
    enTauri();
    const p = preparar("pen");
    llamadas = [];
    p.cambiarTema(undefined);
    expect(llamadas.map((c) => c[0])).toEqual(["tinta_mac_armar"]);
  });

  it("dos trazos seguidos: el cierre diferido del primero no esconde el segundo", async () => {
    forzarPlataforma("mac");
    enTauri();
    const cola: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => cola.push(f));
    responder = async (cmd) => (cmd === "tinta_mac_terminar" ? [{ x: 1, y: 2, p: 0.3, ix: 0, iy: 0, t: 0 }, { x: 5, y: 6, p: 0.7, ix: 0, iy: 0, t: 4 }] : undefined);
    const p = preparar("pen");
    const vaciar = () => { while (cola.length) cola.shift()!(); };
    const a = p.pulsar()!;
    a.soltar!({} as EventoPuntero, p.l);
    await vi.waitFor(() => expect(p.hechos.filter((h) => h === "cerrar:dibujar")).toHaveLength(1));
    llamadas = [];
    const b = p.pulsar()!;
    vaciar();
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_confirmar"]);
    b.soltar!({} as EventoPuntero, p.l);
    await vi.waitFor(() => expect(p.hechos.filter((h) => h === "cerrar:dibujar")).toHaveLength(2));
    vaciar();
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_confirmar", "tinta_mac_terminar", "tinta_mac_ocultar"]);
  });

  it("al pulsar manda el trazo; al soltar crea el ink con los puntos nativos en un paso 'dibujar' y luego esconde la capa", async () => {
    forzarPlataforma("mac");
    enTauri();
    const pts = [
      { x: 1, y: 2, p: 0.3, ix: 0.1, iy: -0.2, t: 0 },
      { x: 5, y: 6, p: 0.7, ix: 0.1, iy: -0.2, t: 4.2 },
    ];
    responder = async (cmd) => (cmd === "tinta_mac_terminar" ? pts : undefined);
    const p = preparar("highlighter");
    llamadas = [];
    const c = p.pulsar()!;
    expect(c.mover).not.toBe(captura.mover);
    expect(llamadas).toEqual([["tinta_mac_confirmar", {
      trazo: { grosor: 4, marcador: true, color: colorRgba("#1a1a22"), camara: { x: 10, y: 20, zoom: 2, ancho: 800, alto: 600 }, origen: [48, 30] },
    }]]);
    c.soltar!({} as EventoPuntero, p.l);
    await vi.waitFor(() => expect(llamadas[llamadas.length - 1]?.[0]).toBe("tinta_mac_ocultar"));
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_confirmar", "tinta_mac_terminar", "tinta_mac_ocultar"]);
    expect(p.hechos).toEqual(["abrir", "cerrar:dibujar"]);
    const ink = p.elementos()[0] as unknown as { type: string; highlighter: boolean; points: unknown[] };
    expect(ink).toMatchObject({ type: "ink", highlighter: true, x: 1, y: 2 });
    expect(ink.points).toEqual([
      { x: 0, y: 0, pressure: 0.3, tiltX: 0.1, tiltY: -0.2, t: 0 },
      { x: 4, y: 4, pressure: 0.7, tiltX: 0.1, tiltY: -0.2, t: 4.2 },
    ]);
  });

  it("el boton derecho no dibuja y cancelar esconde la capa sin crear nada", () => {
    forzarPlataforma("mac");
    enTauri();
    const p = preparar("pen");
    llamadas = [];
    expect(p.pulsar(2)).toBeNull();
    p.pulsar()!.cancelar!(p.l);
    expect(llamadas.map((x) => x[0])).toEqual(["tinta_mac_confirmar", "tinta_mac_cancelar"]);
    expect(p.elementos()).toEqual([]);
  });

  it("en Windows con Tauri no hay lado nativo", () => {
    forzarPlataforma("windows");
    enTauri();
    expect(preparar("pen").pulsar()).toBeNull();
    expect(llamadas).toEqual([]);
  });
});

describe("colorRgba", () => {
  it("lee #rgb, #rrggbb, #rrggbbaa y rgba()", () => {
    expect(colorRgba("#fff")).toEqual([1, 1, 1, 1]);
    expect(colorRgba("#336699")).toEqual([0.2, 0.4, 0.6, 1]);
    expect(colorRgba("#33669900")).toEqual([0.2, 0.4, 0.6, 0]);
    expect(colorRgba("rgba(51, 102, 153, 0.5)")).toEqual([0.2, 0.4, 0.6, 0.5]);
  });
});
