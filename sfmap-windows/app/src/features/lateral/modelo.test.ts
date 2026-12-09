import { describe, expect, it } from "vitest";
import type { Carpeta, ResumenPagina } from "../biblioteca";
import {
  carpetasDe, destinosDeCarpeta, espacios, firmaListas, lienzoVecino, paginasDe, planDe, porNombre, raizDe, recortarMedio, rutaDe,
  type EntradaPlan, type Fila,
} from "./modelo";

const c = (id: string, nombre: string, madre: string | null = null): Carpeta => ({ id, nombre, madre });
const p = (id: string, nombre: string, carpeta: string | null = null): ResumenPagina => ({ id, nombre, carpeta });

const carpetas = [c("n", "Negocio"), c("n1", "Cursos", "n"), c("x", "Personal")];
const paginas = [
  p("a", "Plan 10", "n"), p("b", "Plan 2", "n"), p("d", "Clase 1", "n1"), p("e", "Diario", "x"),
  p("h", "Suelto"), p("f", "Fantasma", "no-existe"),
];
const base = (o: Partial<EntradaPlan> = {}): EntradaPlan => ({ paginas, carpetas, espacio: null, expandidas: new Set(), filtro: "", ...o });
const tipos = (f: Fila[]) => f.map((x) => x.tipo === "etiqueta" ? `etiqueta:${x.texto}` : x.tipo === "rotulo" ? `rotulo:${x.texto}` : `${x.tipo}:${"id" in x ? x.id : ""}`);

describe("jerarquia", () => {
  it("raizDe: la raiz de una raiz es ella; una carpeta desconocida o ausente es huerfana", () => {
    expect(raizDe(carpetas, "n")).toBe("n");
    expect(raizDe(carpetas, "n1")).toBe("n");
    expect(raizDe(carpetas, "no-existe")).toBeNull();
    expect(raizDe(carpetas, null)).toBeNull();
  });

  it("raizDe con un ciclo en `madre` se corta y no cuelga", () => {
    const ciclo = [c("a", "A", "b"), c("b", "B", "a")];
    expect(["a", "b"]).toContain(raizDe(ciclo, "a"));
  });

  it("paginasDe(null) = los huerfanos; dentro de un espacio, las de sus subcarpetas tambien", () => {
    expect(paginasDe(paginas, carpetas, null).map((x) => x.id).sort()).toEqual(["f", "h"]);
    expect(paginasDe(paginas, carpetas, "n").map((x) => x.id).sort()).toEqual(["a", "b", "d"]);
    expect(carpetasDe(carpetas, "n").map((x) => x.id)).toEqual(["n1"]);
    expect(carpetasDe(carpetas, null)).toEqual([]);
  });

  it("espacios: una fila por raiz, por nombre, con la cuenta de sus lienzos", () => {
    expect(espacios(carpetas, paginas).map((e) => [e.carpeta.nombre, e.cuenta])).toEqual([["Negocio", 3], ["Personal", 1]]);
  });

  it("rutaDe: 'Madre › Carpeta' o la carpeta sola; null si esta suelta", () => {
    expect(rutaDe(paginas, carpetas, "d")).toBe("Negocio › Cursos");
    expect(rutaDe(paginas, carpetas, "a")).toBe("Negocio");
    expect(rutaDe(paginas, carpetas, "h")).toBeNull();
    expect(rutaDe(paginas, carpetas, "f")).toBeNull();
    expect(rutaDe(paginas, carpetas, null)).toBeNull();
  });
});

describe("orden natural", () => {
  it("cuenta los numeros como numeros y no distingue mayusculas ni acentos", () => {
    expect(["Plan 10", "Plan 2", "plan 1"].sort(porNombre)).toEqual(["plan 1", "Plan 2", "Plan 10"]);
    expect(porNombre("Árbol", "arbol")).toBe(0);
    expect(["Estructura", "control", "Álbum"].sort(porNombre)).toEqual(["Álbum", "control", "Estructura"]);
  });
});

describe("planDe", () => {
  it("portada: espacios por nombre y, aparte, 'SIN ESPACIO' con los huerfanos", () => {
    expect(tipos(planDe(base()))).toEqual(["espacio:n", "espacio:x", "rotulo:SIN ESPACIO", "pagina:f", "pagina:h"]);
  });

  it("portada vacia: 'Todavia no hay espacios.'", () => {
    expect(tipos(planDe(base({ paginas: [], carpetas: [] })))).toEqual(["etiqueta:Todavía no hay espacios."]);
  });

  it("portada con buscador: busca en TODOS los lienzos por nombre (contiene, minusculas)", () => {
    expect(tipos(planDe(base({ filtro: "plan" })))).toEqual(["pagina:b", "pagina:a"]);
    expect(tipos(planDe(base({ filtro: "zzz" })))).toEqual(["etiqueta:Nada con ese nombre."]);
  });

  it("espacio: rotulo con su nombre en mayusculas, subcarpetas primero (plegadas) y luego los lienzos sueltos", () => {
    expect(tipos(planDe(base({ espacio: "n" })))).toEqual(["rotulo:NEGOCIO", "carpeta:n1", "pagina:b", "pagina:a"]);
  });

  it("una carpeta abierta muestra sus lienzos sangrados; vacia dice 'vacía'", () => {
    const f = planDe(base({ espacio: "n", expandidas: new Set(["n1"]) }));
    expect(tipos(f)).toEqual(["rotulo:NEGOCIO", "carpeta:n1", "pagina:d", "pagina:b", "pagina:a"]);
    const d = f.find((x) => x.tipo === "pagina" && x.id === "d");
    expect(d && d.tipo === "pagina" && d.sangria).toBe(18);
    const vacia = planDe(base({ paginas: [], espacio: "n", expandidas: new Set(["n1"]) }));
    expect(tipos(vacia)).toEqual(["rotulo:NEGOCIO", "carpeta:n1", "etiqueta:vacía", "etiqueta:Todavía no hay lienzos aquí."]);
  });

  it("con filtro, abre todas las carpetas con resultados y esconde las que no tienen", () => {
    expect(tipos(planDe(base({ espacio: "n", filtro: "clase" })))).toEqual(["rotulo:NEGOCIO", "carpeta:n1", "pagina:d"]);
    expect(tipos(planDe(base({ espacio: "n", filtro: "nada" })))).toEqual(["rotulo:NEGOCIO", "etiqueta:Nada con ese nombre."]);
  });

  it("el rotulo de un espacio es la diana de sacar: soltar ahi lleva a la raiz del espacio", () => {
    const r = planDe(base({ espacio: "n" }))[0];
    expect(r.tipo === "rotulo" && r.destino).toEqual({ carpeta: "n" });
  });

  it("un tercer nivel que traigan los datos se PINTA igual", () => {
    const tres = [...carpetas, c("n2", "Sub-sub", "n1")];
    const f = planDe(base({ carpetas: tres, espacio: "n", expandidas: new Set(["n1", "n2"]) }));
    const n2 = f.find((x) => x.tipo === "carpeta" && x.id === "n2");
    expect(n2 && n2.tipo === "carpeta" && n2.sangria).toBe(16);
  });

  it("un orden inyectado reemplaza al natural", () => {
    const f = planDe(base({ espacio: "n", orden: (a, b) => (a < b ? -1 : a > b ? 1 : 0) }));
    expect(tipos(f)).toEqual(["rotulo:NEGOCIO", "carpeta:n1", "pagina:a", "pagina:b"]);
  });
});

describe("anidar carpetas", () => {
  it("solo una carpeta sin hijas se puede mover; a una raiz que no sea ella", () => {
    expect(destinosDeCarpeta(carpetas, "x").destinos.map((k) => k.id)).toEqual(["n"]);
    expect(destinosDeCarpeta(carpetas, "n").destinos).toEqual([]);
    const sub = destinosDeCarpeta(carpetas, "n1");
    expect(sub.destinos.map((k) => k.id)).toEqual(["n", "x"]);
    expect(sub.puedeSalir).toBe(true);
  });
});

describe("firma y recorte", () => {
  it("la firma cambia con ids, nombres o carpetas, y no con el orden de propiedades", () => {
    const f0 = firmaListas(paginas, carpetas);
    expect(firmaListas(paginas.map((x) => ({ ...x })), carpetas)).toBe(f0);
    expect(firmaListas(paginas.map((x) => (x.id === "a" ? { ...x, nombre: "otro" } : x)), carpetas)).not.toBe(f0);
    expect(firmaListas(paginas.map((x) => (x.id === "a" ? { ...x, carpeta: "x" } : x)), carpetas)).not.toBe(f0);
  });

  it("recortarMedio conserva el principio Y el final", () => {
    expect(recortarMedio("Business OS · EL CAMINO A", 10)).toBe("Busin…NO A");
    expect(recortarMedio("corto", 10)).toBe("corto");
    expect(recortarMedio("Business OS · EL CAMINO A", 10)).not.toBe(recortarMedio("Business OS · EL CAMINO B", 10));
    expect([...recortarMedio("abcdefghijklmnop", 8)].length).toBe(8);
  });
});

describe("lienzo vecino en la misma carpeta (Ctrl+AvPág / Ctrl+RePág)", () => {
  const clase = [p("c3", "Clase 10", "k"), p("c1", "Clase 1", "k"), p("c2", "Clase 2", "k"), p("o", "Otra", "n"), p("s", "Suelto")];
  it("siguiente y anterior en el orden del panel, no en el del indice", () => {
    expect(lienzoVecino(clase, "c1", 1)).toBe("c2");
    expect(lienzoVecino(clase, "c2", 1)).toBe("c3");
    expect(lienzoVecino(clase, "c3", -1)).toBe("c2");
    expect(lienzoVecino(clase, "c2", -1)).toBe("c1");
  });
  it("en los bordes no da la vuelta", () => {
    expect(lienzoVecino(clase, "c3", 1)).toBeNull();
    expect(lienzoVecino(clase, "c1", -1)).toBeNull();
  });
  it("un lienzo fuera de carpeta, uno desconocido o ninguno no tienen vecino", () => {
    expect(lienzoVecino(clase, "s", 1)).toBeNull();
    expect(lienzoVecino(clase, "no-existe", 1)).toBeNull();
    expect(lienzoVecino(clase, null, -1)).toBeNull();
  });
  it("usa el orden que tenga el panel", () => {
    const inverso = (a: string, b: string) => porNombre(b, a);
    expect(lienzoVecino(clase, "c1", 1, inverso)).toBeNull();
    expect(lienzoVecino(clase, "c3", 1, inverso)).toBe("c2");
  });
});
