import { describe, expect, it } from "vitest";
import { ICONOS, ICONO_FIGURA, NOMBRES_SPEC_46, PARAMETRICOS_SPEC_46, interiorDe, svgIcono } from "./iconos";

describe("iconos (SPEC 4.6)", () => {
  it("cubre cada nombre de la lista del SPEC con geometria no vacia", () => {
    const faltan = NOMBRES_SPEC_46.filter((n) => !ICONOS[n] || ICONOS[n].length < 20);
    expect(faltan).toEqual([]);
    expect(NOMBRES_SPEC_46.length).toBeGreaterThanOrEqual(60);
  });
  it("cubre las variantes parametricas: alinear(3), linea(3), ruta(3), punta(6), clase(4), grosor, flecha(3)", () => {
    for (const n of PARAMETRICOS_SPEC_46) expect(interiorDe(n).length, n).toBeGreaterThan(20);
    expect(PARAMETRICOS_SPEC_46).toHaveLength(3 + 3 + 3 + 6 + 4 + 3 + 3);
  });
  it("son de plantilla: sin colores fijos (todo currentColor), trazo de 1.6 sobre rejilla de 24, cap y join redondos", () => {
    const s = svgIcono("negrita");
    expect(s).toContain('viewBox="0 0 24 24"');
    expect(s).toContain('stroke="currentColor"');
    expect(s).toContain('stroke-width="1.6"');
    expect(s).toContain('stroke-linecap="round"');
    expect(s).toContain('stroke-linejoin="round"');
    for (const [n, v] of Object.entries(ICONOS)) expect(v, n).not.toMatch(/#[0-9a-fA-F]{3,6}|rgb\(/);
  });
  it("los de herramienta son SOLIDOS (rellenos) y los de la barra de trazo", () => {
    for (const n of ["cursor", "cuadrado", "circulo", "triangulo", "rombo", "estrella", "pildora", "hexagono", "flechaFigura", "seccion", "lapiz", "nota", "textoT"]) {
      expect(ICONOS[n], n).toContain('fill="currentColor"');
    }
    for (const n of ["negrita", "cursiva", "candado", "enlace", "lupa"]) expect(ICONOS[n], n).not.toContain('fill="currentColor"');
  });
  it("cada figura de la rejilla tiene su icono", () => {
    for (const f of ["rect", "pill", "ellipse", "diamond", "triangle", "hexagon", "star", "arrow"]) expect(ICONOS[ICONO_FIGURA[f]], f).toBeTruthy();
  });
  it("la punta del inicio es la de fin espejada", () => {
    expect(interiorDe("punta:flecha:inv")).toContain("scale(-1 1)");
    expect(interiorDe("punta:flecha")).not.toContain("scale(-1 1)");
  });
});
