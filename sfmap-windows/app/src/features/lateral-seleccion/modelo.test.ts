import { describe, expect, it } from "vitest";
import type { Carpeta, ResumenPagina } from "../biblioteca";
import {
  aPlegar, avisoBorrarLote, carpetaVecina, carpetasEnOrden, destinoDeFila, destinoUtilCarpeta, destinoUtilPagina, enOrdenVisible,
  lienzoEnPosicion, lienzoVecino, lienzosEn, puedeArrastrarCarpeta, tramo,
} from "./modelo";

const c = (id: string, nombre: string, madre: string | null = null): Carpeta => ({ id, nombre, madre });
const p = (id: string, nombre: string, carpeta: string | null): ResumenPagina => ({ id, nombre, carpeta });

const carpetas = [c("n", "Negocio"), c("n1", "Cursos", "n"), c("n2", "Archivo", "n"), c("x", "Personal"), c("x1", "Casa", "x")];

describe("tramo (Shift)", () => {
  const vis = ["a", "b", "c", "d", "e"];
  it("marca todo lo que hay entre el ancla y la pulsada, en el orden visible, en cualquier sentido", () => {
    expect(tramo(vis, "b", "d")).toEqual(["b", "c", "d"]);
    expect(tramo(vis, "d", "b")).toEqual(["b", "c", "d"]);
  });
  it("sin ancla (o con un ancla que ya no se ve) marca solo la pulsada", () => {
    expect(tramo(vis, null, "c")).toEqual(["c"]);
    expect(tramo(vis, "zz", "c")).toEqual(["c"]);
  });
  it("una fila que no se ve no marca nada", () => { expect(tramo(vis, "a", "zz")).toEqual([]); });
  it("enOrdenVisible: los marcados en el orden de la lista; los que el filtro esconde, al final", () => {
    expect(enOrdenVisible(new Set(["d", "q", "a"]), vis)).toEqual(["a", "d", "q"]);
  });
});

describe("aviso de borrar en lote", () => {
  it("dice el NUMERO, lista hasta 8 nombres y resume el resto", () => {
    const nombres = Array.from({ length: 10 }, (_, i) => `L${i + 1}`);
    const a = avisoBorrarLote(nombres, 10);
    expect(a.titulo).toBe("Se borrarán 10 lienzos");
    expect(a.boton).toBe("Borrar 10");
    expect(a.cuerpo.split("\n").filter((x) => x.startsWith("· ")).length).toBe(9);
    expect(a.cuerpo).toContain("· …y 2 más");
    expect(a.cuerpo).toContain("Esto no se puede deshacer desde la app.");
    expect(avisoBorrarLote(["A", "B"], 2).cuerpo).not.toContain("más");
  });
});

describe("carpetas en orden y vecina", () => {
  it("cada carpeta seguida de sus hijas; dentro de un espacio las 'madres' son sus hijas directas", () => {
    expect(carpetasEnOrden(carpetas, null).map((k) => k.id)).toEqual(["n", "n2", "n1", "x", "x1"]);
    expect(carpetasEnOrden(carpetas, "n").map((k) => k.id)).toEqual(["n2", "n1"]);
  });
  it("se queda en los extremos: sin vuelta", () => {
    expect(carpetaVecina(carpetas, "n", "n2", -1)).toBeNull();
    expect(carpetaVecina(carpetas, "n", "n1", 1)).toBeNull();
    expect(carpetaVecina(carpetas, "n", "n2", 1)).toBe("n1");
  });
  it("sin cursor (o cursor en el espacio mismo) la primera flecha aterriza en la primera carpeta", () => {
    expect(carpetaVecina(carpetas, "n", null, 1)).toBe("n2");
    expect(carpetaVecina(carpetas, "n", "n", -1)).toBe("n2");
  });
  it("sin carpetas no hay a donde ir", () => { expect(carpetaVecina([], null, null, 1)).toBeNull(); });
});

describe("que se pliega al saltar", () => {
  it("la que se deja atras", () => { expect(aPlegar(carpetas, "n1", "n2")).toEqual(["n1"]); });
  it("salvo que contenga a la nueva: bajar de una madre a su hija es moverse dentro", () => {
    expect(aPlegar(carpetas, "x", "x1")).toEqual([]);
    expect(aPlegar(carpetas, "n", "n1")).toEqual([]);
  });
  it("al salir de una hija hacia otra rama se pliega tambien su madre", () => {
    expect(aPlegar(carpetas, "x1", "n1")).toEqual(["x1", "x"]);
  });
  it("sin carpeta vieja o la misma, nada", () => {
    expect(aPlegar(carpetas, null, "n1")).toEqual([]);
    expect(aPlegar(carpetas, "n1", "n1")).toEqual([]);
  });
  it("un ciclo en `madre` no cuelga la funcion", () => {
    const ciclo = [c("a", "A", "b"), c("b", "B", "a")];
    expect(aPlegar(ciclo, "a", "b")).toEqual([]);
  });
});

describe("lienzos de la carpeta del cursor", () => {
  const ls = [p("l10", "Clase 10", "n1"), p("l2", "Clase 2", "n1"), p("l1", "clase 1", "n1"), p("s", "Suelto", null), p("o", "Otro", "n2")];
  it("orden natural: el 2 antes que el 10, sin mayusculas", () => {
    expect(lienzosEn(ls, "n1").map((x) => x.id)).toEqual(["l1", "l2", "l10"]);
    expect(lienzosEn(ls, null).map((x) => x.id)).toEqual(["s"]);
  });
  it("la primera bajada ENTRA: si el abierto no es de la carpeta, abre el primero (y arriba, el ultimo)", () => {
    const v = lienzosEn(ls, "n1");
    expect(lienzoVecino(v, "o", 1)).toBe("l1");
    expect(lienzoVecino(v, "o", -1)).toBe("l10");
    expect(lienzoVecino(v, null, 1)).toBe("l1");
  });
  it("dentro, recorre sin salir de la carpeta ni dar la vuelta", () => {
    const v = lienzosEn(ls, "n1");
    expect(lienzoVecino(v, "l1", 1)).toBe("l2");
    expect(lienzoVecino(v, "l10", 1)).toBeNull();
    expect(lienzoVecino(v, "l1", -1)).toBeNull();
    expect(lienzoVecino([], "l1", 1)).toBeNull();
  });
  it("el digito es POSICION: el 0 es el primero y el 7 en una carpeta de tres no lleva a ningun lado", () => {
    const v = lienzosEn(ls, "n1");
    expect(lienzoEnPosicion(v, 0)).toBe("l1");
    expect(lienzoEnPosicion(v, 2)).toBe("l10");
    expect(lienzoEnPosicion(v, 7)).toBeNull();
  });
});

describe("arrastrar lienzos", () => {
  it("sobre su propia carpeta no vale; sobre otra, si; la raiz solo si estaba dentro de una carpeta", () => {
    expect(destinoUtilPagina("n1", { carpeta: "n1" })).toBeNull();
    expect(destinoUtilPagina("n1", { carpeta: "n2" })).toEqual({ carpeta: "n2" });
    expect(destinoUtilPagina(null, { carpeta: "n2" })).toEqual({ carpeta: "n2" });
    expect(destinoUtilPagina("n1", { raiz: true })).toEqual({ raiz: true });
    expect(destinoUtilPagina(null, { raiz: true })).toBeNull();
  });
  it("soltar en el vacio no hace nada", () => { expect(destinoUtilPagina("n1", null)).toBeNull(); });
  it("cada fila sabe a donde lleva: espacio, carpeta del ultimo nivel, lienzo (su carpeta), rotulo", () => {
    expect(destinoDeFila({ tipo: "espacio", id: "n", nombre: "N", cuenta: 0 }, null)).toEqual({ carpeta: "n" });
    expect(destinoDeFila({ tipo: "carpeta", id: "n1", nombre: "C", madre: "n", abierta: false, sangria: 0 }, "n")).toEqual({ carpeta: "n1" });
    expect(destinoDeFila({ tipo: "carpeta", id: "t", nombre: "T", madre: "n1", abierta: false, sangria: 0 }, "n")).toBeNull();
    expect(destinoDeFila({ tipo: "pagina", id: "l", nombre: "L", carpeta: "n1", sangria: 0 }, "n")).toEqual({ carpeta: "n1" });
    expect(destinoDeFila({ tipo: "pagina", id: "l", nombre: "L", carpeta: null, sangria: 0 }, null)).toBeNull();
    expect(destinoDeFila({ tipo: "rotulo", texto: "X", cuenta: 0, destino: { raiz: true } }, null)).toEqual({ raiz: true });
    expect(destinoDeFila({ tipo: "etiqueta", texto: "vacía", sangria: 0 }, "n")).toBeNull();
  });
});

describe("arrastrar carpetas", () => {
  const fEsp = (id: string) => ({ tipo: "espacio", id, nombre: id, cuenta: 0 }) as const;
  const rotuloDe = (e: string) => ({ tipo: "rotulo", texto: e, cuenta: 0, destino: { carpeta: e } }) as const;
  it("solo se arrastra una carpeta sin hijas", () => {
    expect(puedeArrastrarCarpeta(carpetas, "n")).toBe(false);
    expect(puedeArrastrarCarpeta(carpetas, "n1")).toBe(true);
    expect(puedeArrastrarCarpeta(carpetas, "no-existe")).toBe(false);
  });
  it("una raiz sin hijas se anida sobre otra raiz; sobre si misma no hace nada", () => {
    const sola = [c("a", "A"), c("b", "B")];
    expect(destinoUtilCarpeta(sola, "a", fEsp("b"), null)).toEqual({ carpeta: "b" });
    expect(destinoUtilCarpeta(sola, "a", fEsp("a"), null)).toBeNull();
  });
  it("sobre una que ya es hija no hace nada (seria el tercer nivel)", () => {
    const f = { tipo: "carpeta", id: "n1", nombre: "C", madre: "n", abierta: false, sangria: 0 } as const;
    expect(destinoUtilCarpeta([...carpetas, c("a", "A")], "a", f, "n")).toBeNull();
  });
  it("soltar una subcarpeta en el rotulo de su espacio la SACA; una raiz en un rotulo no se mueve", () => {
    expect(destinoUtilCarpeta(carpetas, "n1", rotuloDe("n"), "n")).toEqual({ raiz: true });
    expect(destinoUtilCarpeta([c("a", "A")], "a", rotuloDe("a"), "a")).toBeNull();
    expect(destinoUtilCarpeta(carpetas, "n1", { tipo: "rotulo", texto: "SIN ESPACIO", cuenta: 0, destino: { raiz: true } }, null)).toEqual({ raiz: true });
  });
  it("soltar sobre un lienzo o el vacio no anida", () => {
    expect(destinoUtilCarpeta(carpetas, "n1", { tipo: "etiqueta", texto: "x", sangria: 0 }, "n")).toBeNull();
  });
});
