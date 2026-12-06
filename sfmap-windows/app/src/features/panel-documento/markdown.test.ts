import { describe, expect, it } from "vitest";
import { analizar, enLinea } from "./markdown";

describe("enLinea (Markdown.enLinea)", () => {
  it("negrita, cursiva, codigo y liga", () => {
    const t = enLinea("a **b** *c* `d` [e](doc:x.md)");
    expect(t.map((x) => [x.texto, x.negrita, x.cursiva, x.codigo, x.liga])).toEqual([
      ["a ", false, false, false, null], ["b", true, false, false, null], [" ", false, false, false, null],
      ["c", false, true, false, null], [" ", false, false, false, null], ["d", false, false, true, null], [" ", false, false, false, null],
      ["e", false, false, false, "doc:x.md"],
    ]);
  });

  it("un guion bajo pegado a letras no es cursiva (snake_case)", () => {
    const t = enLinea("mi_variable_larga");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ texto: "mi_variable_larga", cursiva: false, negrita: false });
  });

  it("un acento grave sin cierre queda literal", () => {
    expect(enLinea("a `b").map((x) => x.texto).join("")).toBe("a `b");
  });
});

describe("analizar (Markdown.analizar)", () => {
  it("titulos, parrafos que se unen, reglas y citas", () => {
    const b = analizar("# Uno\nlinea a\nlinea b\n\n---\n> cita\n> dos");
    expect(b.map((x) => x.tipo)).toEqual(["titulo", "parrafo", "regla", "cita"]);
    expect(b[1]).toMatchObject({ trozos: [{ texto: "linea a linea b" }] });
  });

  it("puntos con orden y nivel por sangria", () => {
    const b = analizar("- a\n  - b\n1. c");
    expect(b).toMatchObject([{ tipo: "punto", orden: null, nivel: 0 }, { tipo: "punto", orden: null, nivel: 1 }, { tipo: "punto", orden: 1, nivel: 0 }]);
  });

  it("bloque de codigo con lenguaje y sin cerrar", () => {
    const b = analizar("```ts\nconst a = 1;\n```\n~~~\nsin cierre");
    expect(b).toEqual([{ tipo: "codigo", cuerpo: "const a = 1;", lenguaje: "ts" }, { tipo: "codigo", cuerpo: "sin cierre", lenguaje: null }]);
  });

  it("tabla con cabecera, separador y filas", () => {
    const b = analizar("| A | B |\n|---|:-:|\n| 1 | 2 |\n| 3 | 4 |");
    expect(b).toHaveLength(1);
    const t = b[0];
    expect(t.tipo).toBe("tabla");
    if (t.tipo === "tabla") {
      expect(t.cabeza.map((c) => c[0].texto)).toEqual(["A", "B"]);
      expect(t.filas.map((f) => f.map((c) => c[0].texto))).toEqual([["1", "2"], ["3", "4"]]);
    }
  });

  it("frontmatter solo cuenta en la primera linea", () => {
    expect(analizar("---\nclave: \"valor\"\notra: x\n  sigue\n---\ncuerpo")[0]).toEqual({ tipo: "ficha", pares: [["clave", "valor"], ["otra", "x sigue"]] });
    expect(analizar("texto\n---\nk: v\n---").map((x) => x.tipo)).not.toContain("ficha");
  });

  it("# sin espacio no es titulo", () => {
    expect(analizar("#sin")[0].tipo).toBe("parrafo");
  });
});
