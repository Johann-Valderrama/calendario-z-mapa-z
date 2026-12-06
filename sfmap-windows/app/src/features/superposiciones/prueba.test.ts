import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse, validarEnvoltorio } from "../modelo";
import { geometriaTabla } from "../pintor-tabla";

const texto = readFileSync(new URL("./prueba.sfmap", import.meta.url), "utf8");

describe("prueba.sfmap", () => {
  it("lo acepta el validador del modelo y el parser", () => {
    expect(validarEnvoltorio(JSON.parse(texto), texto.length)).toEqual({ ok: true });
    const env = parse(texto);
    expect(env.document.elements.length).toBe(9);
  });

  it("ejercita cada frase de la tabla: escala de anchos, reparto parejo, rowHeight, alto/filas, headerRow", () => {
    const els = parse(texto).document.elements as Record<string, unknown>[];
    const t = (id: string) => geometriaTabla(els.find((e) => e.id === id) as never)!;
    expect(t("tabla-1").anchos).toEqual([120, 200, 140, 100]);
    expect(t("tabla-1").encabezado).toBe(true);
    expect(t("tabla-2").anchos).toEqual([180, 90, 90]);
    expect(t("tabla-2").altoFila).toBe(50);
    expect(t("tabla-2").encabezado).toBe(false);
    expect(t("tabla-3").anchos).toEqual([100, 100, 100]);
    expect(t("tabla-3").altoFila).toBe(38);
  });
});
