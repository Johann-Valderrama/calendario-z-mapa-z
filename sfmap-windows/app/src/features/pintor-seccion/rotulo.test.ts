import { describe, expect, it } from "vitest";
import { tamRotulo, xPastilla } from "./rotulo";

describe("rotulo de seccion", () => {
  it("el tamano crece con el ancho, acotado a 13..24 (Pintor.swift:579)", () => {
    expect(tamRotulo(400)).toBe(13);
    expect(tamRotulo(900)).toBe(13);
    expect(tamRotulo(1220)).toBe(14);
    expect(tamRotulo(3740)).toBeCloseTo(13 + 2840 / 320, 10);
    expect(tamRotulo(6500)).toBe(24);
  });
  it("la pastilla obedece a la alineacion (Pintor.swift:600)", () => {
    expect(xPastilla("left", 100, 500, 80)).toBe(110);
    expect(xPastilla("center", 100, 500, 80)).toBe(310);
    expect(xPastilla("right", 100, 500, 80)).toBe(510);
    expect(xPastilla("otra", 100, 500, 80)).toBe(110);
  });
});
