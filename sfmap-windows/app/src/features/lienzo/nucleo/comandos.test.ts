import { describe, expect, it } from "vitest";
import { el, type Elemento } from "../../modelo";
import { DocumentoVivo, PilaComandos, deshacerEnrutado, diferencia, type Comando } from "./comandos";

const e = (id: string, x = 0): Elemento => ({ id, type: "shape", x, y: 0, width: 10, height: 10, zIndex: 1, mio: { a: [1] } });
const xs = (d: DocumentoVivo) => d.elementos.map((x) => `${x.id}:${x.x}`).join(" ");
const mover = (id: string, dx: number) => (els: readonly Elemento[]) =>
  els.map((x) => (x.id === id ? el.mover(x, dx, 0, { ahora: 1 }) : x));

function doc(...els: Elemento[]) {
  const d = new DocumentoVivo();
  d.cargar(els);
  return d;
}

describe("pila de comandos del documento", () => {
  it("deshacer y rehacer un paso; un paso nuevo borra el futuro", () => {
    const d = doc(e("a"), e("b"));
    expect(d.editar("mover", mover("a", 5))).toBe(true);
    expect(d.editar("mover", mover("b", 7))).toBe(true);
    expect(xs(d)).toBe("a:5 b:7");
    expect(d.deshacer()).toBe("mover");
    expect(xs(d)).toBe("a:5 b:0");
    expect(d.rehacer()).toBe("mover");
    expect(xs(d)).toBe("a:5 b:7");
    d.deshacer();
    d.editar("mover", mover("a", 1));
    expect(d.historial.puedeRehacer).toBe(false);
    expect(d.rehacer()).toBeNull();
    d.deshacer(); d.deshacer();
    expect(xs(d)).toBe("a:0 b:0");
    expect(d.deshacer()).toBeNull();
  });

  it("un cambio sin efecto no gasta paso", () => {
    const d = doc(e("a"));
    expect(d.editar("nada", (els) => els.map((x) => ({ ...x })))).toBe(false);
    expect(d.historial.largo).toBe(0);
  });

  it("campos desconocidos viajan en el parche y vuelven intactos", () => {
    const d = doc(e("a"));
    d.editar("mover", mover("a", 3));
    d.deshacer();
    expect(d.porId("a")).toEqual(e("a"));
  });

  it("borrar y deshacer: vuelve al FINAL del array (paridad Documento.swift:35-46)", () => {
    const d = doc(e("a"), e("b"), e("c"));
    d.editar("eliminar", (els) => els.filter((x) => x.id !== "a"));
    expect(xs(d)).toBe("b:0 c:0");
    d.deshacer();
    expect(xs(d)).toBe("b:0 c:0 a:0");
    d.rehacer();
    expect(d.porId("a")).toBeUndefined();
  });

  it("gesto: decenas de cambios (volatiles incluidos) son UN paso", () => {
    const d = doc(e("a"));
    const persist: boolean[] = [];
    d.alCambiar = (p) => persist.push(p);
    d.abrirGesto();
    for (let i = 0; i < 30; i++) d.volatil(mover("a", 1));
    d.editar("dentro", mover("a", 10));
    expect(d.historial.largo).toBe(0);
    expect(d.cerrarGesto("mover")).toBe(true);
    expect(d.historial.largo).toBe(1);
    expect(d.historial.etiquetaDeshacer).toBe("mover");
    expect(persist[persist.length - 1]).toBe(true);
    expect(persist.slice(0, 30).every((p) => p === false)).toBe(true);
    d.deshacer();
    expect(xs(d)).toBe("a:0");
  });

  it("gesto que no movio nada: ni paso ni sucio (A-12.3)", () => {
    const d = doc(e("a"));
    let persistentes = 0;
    d.alCambiar = (p) => { if (p) persistentes++; };
    const crudo = (dx: number) => (els: readonly Elemento[]) => els.map((x) => ({ ...x, x: (x.x as number) + dx }));
    d.abrirGesto();
    d.volatil(crudo(4));
    d.volatil(crudo(-4));
    expect(d.cerrarGesto("mover")).toBe(false);
    expect(d.historial.largo).toBe(0);
    expect(persistentes).toBe(0);
  });

  it("cancelar el gesto devuelve el estado previo", () => {
    const d = doc(e("a"));
    d.abrirGesto();
    d.volatil(mover("a", 50));
    d.cancelarGesto();
    expect(xs(d)).toBe("a:0");
    expect(d.historial.largo).toBe(0);
  });

  it("agrupar: varios comandos registrados = UN paso, revertidos en orden inverso", () => {
    const pila = new PilaComandos<string>();
    const agregar = (s: string): Comando<string> => ({ etiqueta: s, aplicar: (x) => x + s, revertir: (x) => x.slice(0, -s.length) });
    let s = "";
    pila.abrirGrupo("tres");
    s = pila.ejecutar(s, agregar("a"));
    pila.abrirGrupo("anidado");
    s = pila.ejecutar(s, agregar("b"));
    pila.cerrarGrupo();
    s = pila.ejecutar(s, agregar("c"));
    expect(pila.cerrarGrupo()).toBe(true);
    expect(pila.largo).toBe(1);
    expect(s).toBe("abc");
    const r = pila.deshacer(s)!;
    expect(r).toEqual({ estado: "", etiqueta: "tres" });
    expect(pila.rehacer("")!.estado).toBe("abc");
    pila.abrirGrupo("vacio");
    expect(pila.cerrarGrupo()).toBe(false);
    expect(pila.largo).toBe(1);
  });

  it("tope de 200 pasos", () => {
    const d = doc(e("a"));
    for (let i = 0; i < 205; i++) d.editar("mover", mover("a", 1));
    expect(d.historial.largo).toBe(200);
  });

  it("diferencia por id, no por posicion", () => {
    const a = e("a"), b = e("b");
    expect(diferencia([a, b], [b, a])).toEqual({ agregados: [], antes: [], despues: [], quitados: [] });
  });
});

describe("deshacer de texto separado del documento (A-2.9, A-12)", () => {
  it("con el editor activo, Ctrl+Z deshace el TEXTO y no toca el documento", () => {
    const d = doc(e("a"));
    d.editar("mover", mover("a", 9));
    const pilaTexto = new PilaComandos<string>();
    let texto = "";
    const tecleo = (s: string): Comando<string> => ({ etiqueta: "teclear", aplicar: (x) => x + s, revertir: (x) => x.slice(0, -s.length) });
    texto = pilaTexto.ejecutar(texto, tecleo("ho"));
    texto = pilaTexto.ejecutar(texto, tecleo("la"));
    let editorAbierto = true;
    const foco = {
      activo: () => editorAbierto,
      deshacer: () => { const r = pilaTexto.deshacer(texto); if (r) texto = r.estado; },
      rehacer: () => { const r = pilaTexto.rehacer(texto); if (r) texto = r.estado; },
    };
    expect(deshacerEnrutado([foco], d)).toBeNull();
    expect(texto).toBe("ho");
    expect(xs(d)).toBe("a:9");
    deshacerEnrutado([foco], d, true);
    expect(texto).toBe("hola");
    editorAbierto = false;
    d.editar("escribir", (els) => els.map((x) => (x.id === "a" ? el.poner(x, "title", texto, { ahora: 2 }) : x)));
    expect(deshacerEnrutado([foco], d)).toBe("escribir");
    expect(d.porId("a")!.title).toBeUndefined();
    expect(texto).toBe("hola");
    expect(deshacerEnrutado([foco], d)).toBe("mover");
    expect(xs(d)).toBe("a:0");
  });
});
