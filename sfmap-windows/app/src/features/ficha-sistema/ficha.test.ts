import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { markdown, tiene, tituloDe } from "./ficha";

const nodo = (id: string, name: string) => ({ id, type: "shape", name, x: 0, y: 0, width: 10, height: 10 }) as unknown as Elemento;
const conector = (extra: Record<string, unknown>) => ({ id: "c1", type: "connector", fromId: "a", toId: "b", ...extra }) as unknown as Elemento;
const nodos = [nodo("a", "Origen"), nodo("b", "Destino")];

describe("FichaSistema", () => {
  it("tiene ficha con relation, evidence o decision, aunque sean null", () => {
    expect(tiene(conector({}))).toBe(false);
    expect(tiene(conector({ relation: null }))).toBe(true);
    expect(tiene(conector({ evidence: [] }))).toBe(true);
    expect(tiene(conector({ decision: {} }))).toBe(true);
  });

  it("markdown de un conector con relacion, evidencia y decision", () => {
    const e = conector({
      name: "Paso 1",
      relation: { action: "Envia", status: "observed", condition: "si hay datos", evidence: [{ title: "Acta", url: "https://x.test", date: "2026-01-02", status: "declared" }] },
      decision: { question: "Q", result: "R" },
      note: "Nota final",
    });
    expect(markdown(e, nodos)).toBe([
      "# Paso 1", "**Origen → Destino**", "Envia", "Estado: Observado", "Condición: si hay datos", "[Ver origen](node:a) · [Ver destino](node:b)",
      "## Evidencia", "- [Acta](https://x.test) · 2026-01-02 · Declarado por su autor",
      "## Decisión", "**Pregunta:** Q", "**Resultado:** R", "Nota final",
    ].join("\n\n"));
  });

  it("sin evidencia y sin resultado lo dice", () => {
    const md = markdown(conector({ relation: {}, decision: { hypothesis: "H" } }), nodos);
    expect(md).toContain("Relación sin acción documentada");
    expect(md).toContain("Estado: Sin verificar");
    expect(md).toContain("Sin evidencia adjunta. La conexión por sí sola no prueba el recorrido.");
    expect(md).toContain("Resultado: todavía no medido.");
  });

  it("el titulo cae al nombre del nodo y al id", () => {
    expect(tituloDe(nodo("a", "Origen"), nodos)).toBe("Origen");
    expect(tituloDe(conector({ relation: {} }), nodos)).toBe("c1");
  });
});
