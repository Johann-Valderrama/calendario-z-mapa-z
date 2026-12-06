import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearDateKit } from "../dia";
import { estadoVacio, type Servicio, type TareaDia } from "../fuentes-dia";
import type { Elemento } from "../modelo";
import { temaClaro } from "../tema";
import { elegirVista } from "../vistas-tareas";
import { crearCierreDeTareas, limpiarCerradas, margenCasilla, pintarWidgetTareas, tareaEn } from ".";

const kit = crearDateKit("America/Bogota");
const ahora = new Date("2026-12-05T20:00:30Z");
const widget: Elemento = { id: "w", type: "shape", role: "widget", x: 100, y: 200, width: 880, height: 1124, opacity: 1, widget: { tipo: "tareas" } };

function ctxFalso() {
  const textos: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(obj, k) {
      if (k in obj) return obj[k];
      if (k === "fillText") return (s: string) => { textos.push(s); };
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => {};
    },
    set(obj, k, v) { obj[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, textos };
}

const tarea = (id: string, dia: string | null, extra: Partial<TareaDia> = {}): TareaDia => ({
  id, contenido: `tarea ${id}`, prioridad: 4, dia, hora: null, frente: "OPS", frenteId: "p", etiquetas: [], estado: null, ...extra,
});

function pintar(tareas: TareaDia[] | undefined, extra: Partial<ReturnType<typeof estadoVacio>> = {}) {
  const dia = { ...estadoVacio(), ...extra };
  if (tareas !== undefined) dia.tareas = { valor: tareas, alDia: ahora };
  const { ctx, textos } = ctxFalso();
  pintarWidgetTareas(ctx, widget, temaClaro, { dia, kit, ahora });
  return textos;
}

beforeAll(() => {
  if (!("Path2D" in globalThis)) {
    (globalThis as Record<string, unknown>).Path2D = class { roundRect() {} ellipse() {} moveTo() {} arcTo() {} closePath() {} };
  }
});
beforeEach(() => { limpiarCerradas(); elegirVista("hoy"); });

describe("pintura del widget de tareas", () => {
  it("sin lectura de Todoist solo pinta cabecera y chips, nunca una lista vacia", () => {
    const textos = pintar(undefined);
    expect(textos).toContain("sin lectura");
    expect(textos).toEqual(expect.arrayContaining(["Hoy", "7 días", "Todo"]));
    expect(textos.some((s) => s.startsWith("Sin tareas"))).toBe(false);
    expect(tareaEn("w", { x: 120, y: 260 })).toBeNull();
  });
  it("con lectura vacia dice que no hay tareas para hoy", () => {
    expect(pintar([])).toContain("Sin tareas pendientes para hoy.");
  });
  it("cada tarea de hoy deja su casilla de 19 en la fila, y el titulo no es blanco de cierre", () => {
    pintar([tarea("a", "2026-12-05"), tarea("b", "2026-12-05")]);
    const x0 = 100 + 26;
    expect(tareaEn("w", { x: x0 + 9, y: 0 })).toBeNull();
    const y = (n: number) => 200 + 60 + 52 + 26 + n * 82 + 4 + 9;
    expect(tareaEn("w", { x: x0 + 9, y: y(0) })).toBe("a");
    expect(tareaEn("w", { x: x0 + 9, y: y(1) })).toBe("b");
    expect(tareaEn("w", { x: x0 - 4, y: y(0) })).toBe("a");
    expect(tareaEn("w", { x: x0 - 6, y: y(0) })).toBeNull();
    expect(tareaEn("w", { x: x0 + 200, y: y(0) })).toBeNull();
  });
  it("una tarea cerrada deja de pintarse y de tener casilla", async () => {
    const lista = [tarea("a", "2026-12-05"), tarea("b", "2026-12-05")];
    const cierre = crearCierreDeTareas({ servicio: servicioFalso().servicio, redibujar: () => {}, avisar: () => {}, refrescar: async () => {} });
    pintar(lista);
    await cierre.pulsarCasilla("a");
    const textos = pintar(lista);
    expect(textos).toContain("tarea b");
    expect(textos).not.toContain("tarea a");
  });
  it("un titulo que empieza por el prefijo del curso se pinta reescrito y su casilla conserva el id", () => {
    const textos = pintar([
      tarea("c", "2026-12-05", { contenido: "Curso N4 Business OS: modulo 3" }),
      tarea("d", "2026-12-05", { contenido: "Sobre el Curso N4 Business OS: nada" }),
    ]);
    expect(textos).toContain("Preparar contenido del curso N4 Business OS");
    expect(textos).not.toContain("Curso N4 Business OS: modulo 3");
    expect(textos).toContain("Sobre el Curso N4 Business OS: nada");
    expect(tareaEn("w", { x: 100 + 26 + 9, y: 200 + 60 + 52 + 26 + 4 + 9 })).toBe("c");
  });
  it("el margen de la casilla crece con el objetivo tactil y nunca baja de 5", () => {
    expect(margenCasilla(0, 1)).toBe(5);
    expect(margenCasilla(44, 1)).toBe(12.5);
    expect(margenCasilla(44, 0.5)).toBe(34.5);
  });
});

function servicioFalso(fallo: string | null = null) {
  const cierres: string[] = [];
  const servicio = { cerrarTarea: async (id: string) => { cierres.push(id); return fallo; } } as unknown as Servicio;
  return { servicio, cierres };
}

describe("cerrar una tarea desde su casilla", () => {
  function armar(fallo: string | null = null) {
    const s = servicioFalso(fallo);
    const avisos: string[] = [];
    let redibujos = 0, refrescos = 0;
    const cierre = crearCierreDeTareas({
      servicio: s.servicio, redibujar: () => { redibujos++; }, avisar: (m, e) => { avisos.push(`${e ? "error" : "ok"}:${m}`); }, refrescar: async () => { refrescos++; },
    });
    return { ...s, avisos, cierre, cuenta: () => ({ redibujos, refrescos }) };
  }

  it("marcar la casilla envia UNA peticion y repetirla no duplica", async () => {
    const t = armar();
    expect(await t.cierre.pulsarCasilla("a")).toBe(true);
    expect(await t.cierre.pulsarCasilla("a")).toBe(false);
    expect(t.cierres).toEqual(["a"]);
    expect(t.avisos).toEqual(["ok:tarea cerrada ✓"]);
    expect(t.cuenta()).toEqual({ redibujos: 1, refrescos: 1 });
  });
  it("dos pulsaciones sin esperar tampoco duplican", async () => {
    const t = armar();
    const [a, b] = await Promise.all([t.cierre.pulsarCasilla("a"), t.cierre.pulsarCasilla("a")]);
    expect([a, b]).toEqual([true, false]);
    expect(t.cierres).toEqual(["a"]);
  });
  it("si falla, la casilla se desmarca, se avisa con el motivo y se puede reintentar", async () => {
    const t = armar("HTTP 500");
    expect(await t.cierre.pulsarCasilla("a")).toBe(true);
    expect(t.avisos).toEqual(["error:⚠︎ no se pudo cerrar la tarea · HTTP 500"]);
    expect(t.cuenta()).toEqual({ redibujos: 2, refrescos: 0 });
    expect(await t.cierre.pulsarCasilla("a")).toBe(true);
    expect(t.cierres).toEqual(["a", "a"]);
  });
  it("pulsar en el punto de la casilla cierra SU tarea; pulsar el titulo no cierra nada", async () => {
    const t = armar();
    pintar([tarea("a", "2026-12-05"), tarea("b", "2026-12-05")]);
    const x0 = 126, y = (n: number) => 200 + 60 + 52 + 26 + n * 82 + 4 + 9;
    expect(await t.cierre.pulsarEn("w", { x: x0 + 300, y: y(0) })).toBe(false);
    expect(await t.cierre.pulsarEn("w", { x: x0 + 9, y: y(1) })).toBe(true);
    expect(await t.cierre.pulsarEn("w", { x: x0 + 9, y: y(1) })).toBe(false);
    expect(t.cierres).toEqual(["b"]);
  });
});
