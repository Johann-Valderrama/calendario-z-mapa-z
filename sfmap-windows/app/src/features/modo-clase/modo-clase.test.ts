import { afterEach, describe, expect, it } from "vitest";
import {
  Camara, CacheImagenes, dibujarEscena, registrarFondo, registrarPintor, type EventoTecla, type Lienzo,
} from "../lienzo";
import type { Elemento } from "../modelo";
import {
  activarModoClase, ajusteEscena, atajoModoClase, DURACION_MS, Estado, gesto, orden, RECORRIDO, suave, tope,
} from ".";

const rect = (id: string, escena?: unknown, tipo = "shape"): Elemento => {
  const e: Elemento = { id, type: tipo, shape: "rect", role: "card", x: 20, y: 20, width: 80, height: 40 };
  if (escena) e.escena = escena as Elemento[string];
  return e;
};

function reloj() {
  let t = 1000;
  const cola: (() => void)[] = [];
  const st = new Estado(() => t, (f) => cola.push(f), () => { cola.length = 0; });
  return { st, avanzar(ms: number) { t += ms; }, latir() { const f = cola.shift(); f?.(); }, cola };
}

const tecla = (codigo: string, tecla = ""): EventoTecla => ({
  tipo: "bajar", tecla, codigo, mods: { ctrl: false, shift: false, alt: false, meta: false }, repetida: false, enCampo: false, original: null,
});

describe("lectura de la escena (EnactarTests.testLecturaDeEscena)", () => {
  it("orden, gesto y tope como Enactar.swift", () => {
    const e = rect("a", { orden: 3, gesto: "trazar" });
    expect(orden(e)).toBe(3);
    expect(gesto(e)).toBe("trazar");
    const d = rect("b");
    expect(orden(d)).toBe(0);
    expect(gesto(d)).toBe("aparecer");
    expect(tope([e, d])).toBe(3);
  });
  it("orden tolerante como Json.num y truncado como Int(n); negativo a 0; gesto desconocido a aparecer", () => {
    expect(orden(rect("a", { orden: "2" }))).toBe(2);
    expect(orden(rect("a", { orden: 2.9 }))).toBe(2);
    expect(orden(rect("a", { orden: -4 }))).toBe(0);
    expect(orden(rect("a", { orden: "x" }))).toBe(0);
    expect(orden({ ...rect("a"), escena: 5 })).toBe(0);
    expect(gesto(rect("a", { gesto: "Subir" }))).toBe("aparecer");
    expect(gesto(rect("a", { gesto: 3 }))).toBe("aparecer");
  });
});

describe("el estado (EnactarTests.testElPasoViveEntreCeroYElTope)", () => {
  it("el paso vive entre cero y el tope y no avanza fuera del modo", () => {
    const { st } = reloj();
    st.entrar(2);
    expect(st.paso).toBe(0);
    expect(st.retroceder()).toBe(false);
    expect(st.avanzar()).toBe(true);
    expect(st.avanzar()).toBe(true);
    expect(st.avanzar()).toBe(false);
    expect(st.paso).toBe(2);
    st.salir();
    expect(st.avanzar()).toBe(false);
    expect(st.activo).toBe(false);
    expect(st.paso).toBe(0);
  });
  it("avanzar anima 450 ms y el reloj muere al acabar; retroceder y revelarTodo no animan", () => {
    const r = reloj();
    r.st.entrar(3);
    r.st.avanzar();
    expect(r.st.progreso).toBe(0);
    expect(r.st.animando).toBe(true);
    r.avanzar(DURACION_MS / 2); r.latir();
    expect(r.st.progreso).toBeCloseTo(0.5);
    expect(r.cola.length).toBe(1);
    r.avanzar(DURACION_MS); r.latir();
    expect(r.st.progreso).toBe(1);
    expect(r.cola.length).toBe(0);
    r.st.avanzar();
    r.st.retroceder();
    expect(r.st.paso).toBe(1);
    expect(r.st.progreso).toBe(1);
    expect(r.cola.length).toBe(0);
    r.st.revelarTodo();
    expect(r.st.paso).toBe(3);
    expect(r.st.progreso).toBe(1);
  });
  it("el suavizado es monotono y cierra en uno (testElSuavizadoEsMonotonoYCierraEnUno)", () => {
    expect(suave(0)).toBeCloseTo(0, 3);
    expect(suave(1)).toBeCloseTo(1, 3);
    let previo = -1;
    for (let i = 0; i <= 10; i++) { const v = suave(i / 10); expect(v).toBeGreaterThan(previo); previo = v; }
  });
});

describe("el pintado (conEscena)", () => {
  it("lo que no toca no se pinta; lo ya dicho y el decorado se pintan normal; fuera del modo todo se pinta", () => {
    const { st } = reloj();
    const e = rect("a", { orden: 1, gesto: "aparecer" });
    expect(ajusteEscena(e, st)).toBeNull();
    st.entrar(2);
    expect(ajusteEscena(e, st)).toEqual({ ocultar: true });
    expect(ajusteEscena(rect("d"), st)).toBeNull();
    st.revelarTodo();
    expect(ajusteEscena(e, st)).toBeNull();
  });
  it("secciones y conectores nunca se ocultan", () => {
    const { st } = reloj();
    st.entrar(5);
    expect(ajusteEscena(rect("f", { orden: 4 }, "frame"), st)).toBeNull();
    expect(ajusteEscena(rect("c", { orden: 4 }, "connector"), st)).toBeNull();
    expect(ajusteEscena(rect("t", { orden: 4 }, "text"), st)).toEqual({ ocultar: true });
  });
  it("el mecanismo de una seccion o un conector, en la pasada de contenido, pasa por la escena", () => {
    const { st } = reloj();
    st.entrar(5);
    expect(ajusteEscena(rect("f", { orden: 4 }, "frame"), st, "seccion")).toBeNull();
    expect(ajusteEscena(rect("f", { orden: 4 }, "frame"), st, "contenido")).toEqual({ ocultar: true });
    expect(ajusteEscena(rect("c", { orden: 4 }, "connector"), st, "contenido")).toEqual({ ocultar: true });
  });
  it("cada gesto a mitad de su entrada, con las cuentas de Enactar.conEscena", () => {
    const r = reloj();
    r.st.entrar(1);
    r.st.avanzar();
    r.avanzar(DURACION_MS * 0.3);
    const p = suave(0.3), d = RECORRIDO * (1 - p);
    const a = (g: string) => ajusteEscena(rect("a", { orden: 1, gesto: g }), r.st);
    expect(a("aparecer")).toEqual({ capa: p });
    expect(a("subir")).toEqual({ capa: p, desplazar: { x: 0, y: d } });
    expect(a("bajar")).toEqual({ capa: p, desplazar: { x: 0, y: -d } });
    expect(a("izq")).toEqual({ capa: p, desplazar: { x: -d, y: 0 } });
    expect(a("der")).toEqual({ capa: p, desplazar: { x: d, y: 0 } });
    expect(a("crecer")).toEqual({ capa: p, escala: 0.9 + 0.1 * p });
    expect(a("trazar")).toEqual({ capa: 1, recorte: { x: -20, y: -40, width: 160 * p, height: 160 } });
  });
  it("el trazar del paso actual sigue recortado al terminar su entrada", () => {
    const { st } = reloj();
    st.entrar(1);
    st.revelarTodo();
    expect(ajusteEscena(rect("a", { orden: 1, gesto: "trazar" }), st)).toEqual({ capa: 1, recorte: { x: -20, y: -40, width: 160, height: 160 } });
  });
});

describe("las teclas (Lienzo.swift:2285-2300)", () => {
  const l = { elementos: [rect("a", { orden: 1 }), rect("b", { orden: 2 })] } as unknown as Lienzo;
  it("F5 entra con el tope de la pagina y sale; fuera del modo las demas teclas pasan", () => {
    const { st } = reloj();
    const a = atajoModoClase(st);
    expect(a.accion(tecla("ArrowRight"), l)).toBe(false);
    expect(a.accion(tecla("F5"), l)).toBe(true);
    expect([st.activo, st.tope, st.paso]).toEqual([true, 2, 0]);
    expect(a.accion(tecla("F5"), l)).toBe(true);
    expect(st.activo).toBe(false);
  });
  it("→ y Espacio avanzan, ← retrocede, R revela todo, Esc sale; ninguna otra tecla actua", () => {
    const { st } = reloj();
    const a = atajoModoClase(st);
    a.accion(tecla("F5"), l);
    a.accion(tecla("ArrowRight", "ArrowRight"), l);
    a.accion(tecla("Space", " "), l);
    expect(st.paso).toBe(2);
    a.accion(tecla("ArrowLeft", "ArrowLeft"), l);
    expect(st.paso).toBe(1);
    for (const [c, t] of [["Delete", "Delete"], ["KeyV", "v"], ["Digit1", "1"], ["ArrowUp", "ArrowUp"], ["Enter", "Enter"]]) {
      expect(a.accion(tecla(c, t), l)).toBe(true);
    }
    expect([st.activo, st.paso]).toEqual([true, 1]);
    a.accion(tecla("KeyR", "R"), l);
    expect(st.paso).toBe(2);
    a.accion(tecla("Escape", "Escape"), l);
    expect(st.activo).toBe(false);
  });
  it("los atajos del menu pasan (ATJ-A) y los demas con Ctrl siguen tragados", () => {
    const { st } = reloj();
    const a = atajoModoClase(st);
    a.accion(tecla("F5"), l);
    a.accion(tecla("ArrowRight", "ArrowRight"), l);
    const con = (codigo: string, t: string, shift = false): EventoTecla => ({ ...tecla(codigo, t), mods: { ctrl: true, shift, alt: false, meta: false } });
    const delMenu: [string, string, boolean][] = [
      ["KeyZ", "z", false], ["KeyZ", "z", true], ["KeyS", "s", false], ["Slash", "/", false], ["KeyA", "a", false], ["KeyR", "r", false],
      ["KeyN", "n", false], ["KeyN", "n", true], ["KeyI", "i", false], ["KeyE", "e", false], ["KeyT", "t", false], ["KeyB", "b", true],
      ["Digit0", "0", false], ["Comma", ",", false], ["BracketRight", "]", false], ["BracketLeft", "[", true], ["KeyC", "c", false],
      ["PageDown", "PageDown", false], ["PageUp", "PageUp", false],
    ];
    for (const [c, t, s] of delMenu) expect(a.accion(con(c, t, s), l), `Ctrl${s ? "+Shift" : ""}+${t}`).toBe(false);
    expect(a.accion({ ...tecla("Digit1", "!"), mods: { ctrl: false, shift: true, alt: false, meta: false } }, l)).toBe(false);
    for (const [c, t, s] of [["KeyD", "d", false], ["KeyK", "k", false], ["KeyG", "g", false], ["KeyX", "x", false], ["KeyV", "v", false], ["KeyL", "l", true]] as const) {
      expect(a.accion(con(c, t, s), l), `Ctrl${s ? "+Shift" : ""}+${t}`).toBe(true);
    }
    expect([st.activo, st.paso]).toEqual([true, 1]);
  });
});

describe("integracion con el nucleo", () => {
  const quitar: (() => void)[] = [];
  afterEach(() => { for (const q of quitar.splice(0)) q(); });

  function grabar() {
    const llamadas: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(o, k: string) {
        if (k in o) return o[k];
        return (...args: unknown[]) => { llamadas.push(`${k}(${args.map((x) => (typeof x === "number" ? Math.round(x * 100) / 100 : typeof x)).join(",")})`); };
      },
      set(o, k: string, v) { o[k] = v; if (k === "globalAlpha") llamadas.push(`alfa=${Math.round(Number(v) * 100) / 100}`); return true; },
    });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, llamadas };
  }
  const cuadro = (els: Elemento[], ctx: CanvasRenderingContext2D, exportando = false) => dibujarEscena(ctx, {
    elementos: els, camara: new Camara({ x: 60, y: 40, zoom: 1 }, 200, 120), dpr: 1, tema: null, detalle: true, exportando,
    editandoId: null, imagenes: new CacheImagenes(), porId: () => undefined, redibujar: () => {}, lienzo: null,
  });

  it("el filtro oculta, desplaza y recorta en el cuadro en pantalla y no toca el export", () => {
    const pintados: string[] = [];
    quitar.push(registrarPintor("shape", { pintar: (_c, e) => { pintados.push(String(e.id)); } }));
    const r = reloj();
    const lz = { elementos: [], redibujar() {}, on: () => () => {} } as unknown as Lienzo;
    quitar.push(activarModoClase(lz, r.st));
    const els = [rect("dec"), rect("p1", { orden: 1, gesto: "subir" }), rect("p2", { orden: 2, gesto: "trazar" })];
    r.st.entrar(2);
    cuadro(els, grabar().ctx);
    expect(pintados.splice(0)).toEqual(["dec"]);
    cuadro(els, grabar().ctx, true);
    expect(pintados.splice(0)).toEqual(["dec", "p1", "p2"]);
    r.st.avanzar();
    const g1 = grabar();
    cuadro(els, g1.ctx);
    expect(pintados.splice(0)).toEqual(["dec", "p1"]);
    expect(g1.llamadas).toContain(`translate(0,${RECORRIDO})`);
    expect(g1.llamadas).toContain("alfa=0");
    r.st.revelarTodo();
    const g2 = grabar();
    cuadro(els, g2.ctx);
    expect(pintados.splice(0)).toEqual(["dec", "p1", "p2"]);
    expect(g2.llamadas).toContain("rect(-20,-40,160,160)");
    expect(g2.llamadas.filter((x) => x === "clip()").length).toBe(1);
  });

  it("en modo clase el fondo es liso y al salir vuelve el fondo de antes", () => {
    const marcas: string[] = [];
    quitar.push(registrarFondo(() => { marcas.push("puntos"); }));
    const r = reloj();
    const lz = { elementos: [], redibujar() {}, on: () => () => {} } as unknown as Lienzo;
    quitar.push(activarModoClase(lz, r.st));
    cuadro([], grabar().ctx);
    expect(marcas.splice(0)).toEqual(["puntos"]);
    r.st.entrar(0);
    const g = grabar();
    cuadro([], g.ctx);
    expect(marcas.splice(0)).toEqual([]);
    expect(g.llamadas).toContain("fillRect(0,0,200,120)");
    expect(g.llamadas.some((x) => x.startsWith("arc("))).toBe(false);
    r.st.salir();
    cuadro([], grabar().ctx);
    expect(marcas.splice(0)).toEqual(["puntos"]);
  });
});

describe("cambiar de lienzo en modo clase", () => {
  function lienzoFalso() {
    const oyentes: ((recarga: boolean) => void)[] = [];
    const lz = {
      elementos: [rect("a", { orden: 1 })] as Elemento[],
      redibujar() {},
      on(ev: string, f: (recarga: boolean) => void) { if (ev === "pagina") oyentes.push(f); return () => {}; },
    };
    return { lz, abrir(els: Elemento[], recarga = false) { lz.elementos = els; for (const f of oyentes) f(recarga); } };
  }
  it("abrir otro lienzo sigue en modo clase desde el paso 0 con el tope del nuevo", () => {
    const r = reloj();
    const f = lienzoFalso();
    const quitar = activarModoClase(f.lz as unknown as Lienzo, r.st);
    r.st.entrar(1);
    r.st.avanzar();
    f.abrir([rect("x", { orden: 1 }), rect("y", { orden: 3 })]);
    expect([r.st.activo, r.st.paso, r.st.tope]).toEqual([true, 0, 3]);
    quitar();
  });
  it("recargar el mismo lienzo no reinicia la escena, y fuera del modo abrir no entra", () => {
    const r = reloj();
    const f = lienzoFalso();
    const quitar = activarModoClase(f.lz as unknown as Lienzo, r.st);
    r.st.entrar(1);
    r.st.avanzar();
    f.abrir([rect("x", { orden: 1 })], true);
    expect([r.st.activo, r.st.paso]).toEqual([true, 1]);
    r.st.salir();
    f.abrir([rect("y", { orden: 2 })]);
    expect(r.st.activo).toBe(false);
    quitar();
  });
});
