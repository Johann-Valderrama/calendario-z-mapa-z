import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import {
  aceptaPuertos, cajaDeManijas, cajaDeSeleccion, centroGiro, centroManija, cercaDe, codosDe, extremoEn, extremosDe, giroEnEsquina,
  manijaEn, puertoEn, puertosDe, seleccionSoloTexto,
} from "./geometria";

const R = { x: 100, y: 200, width: 80, height: 40 };
const caja = (id: string, tipo: string, extra: Record<string, unknown> = {}): Elemento =>
  ({ id, type: tipo, x: 0, y: 0, width: 50, height: 30, ...extra }) as Elemento;

describe("manijas", () => {
  it("los 8 centros caen en esquinas y puntos medios", () => {
    expect(centroManija(R, "nw")).toEqual({ x: 100, y: 200 });
    expect(centroManija(R, "n")).toEqual({ x: 140, y: 200 });
    expect(centroManija(R, "se")).toEqual({ x: 180, y: 240 });
    expect(centroManija(R, "w")).toEqual({ x: 100, y: 220 });
  });

  it("el tirador de giro queda a 26 px de PANTALLA arriba del borde: 26/z en mundo", () => {
    expect(centroGiro(R, 1)).toEqual({ x: 140, y: 174 });
    expect(centroGiro(R, 2)).toEqual({ x: 140, y: 187 });
  });

  it("manijaEn: el giro se prueba primero; las manijas dan 7,5 px de agarre", () => {
    expect(manijaEn(R, { x: 140, y: 174 }, 1)).toBe("rotate");
    expect(manijaEn(R, { x: 106, y: 206 }, 1)).toBe("nw");
    expect(manijaEn(R, { x: 107, y: 200 }, 1)).toBe("nw");
    expect(manijaEn(R, { x: 140, y: 220 }, 1)).toBeNull();
  });

  it("un bloque de texto no tiene n ni s ni tirador de giro", () => {
    expect(manijaEn(R, { x: 140, y: 200 }, 1, true)).toBeNull();
    expect(manijaEn(R, { x: 140, y: 174 }, 1, true)).toBeNull();
    expect(manijaEn(R, { x: 180, y: 220 }, 1, true)).toBe("e");
  });

  it("giroEnEsquina: solo el cuadrante exterior, fuera de la manija", () => {
    expect(giroEnEsquina(R, { x: 92, y: 192 }, 1)).toBe("nw");
    expect(giroEnEsquina(R, { x: 188, y: 248 }, 1)).toBe("se");
    expect(giroEnEsquina(R, { x: 104, y: 204 }, 1)).toBeNull();
    expect(giroEnEsquina(R, { x: 95, y: 215 }, 1)).toBeNull();
    expect(giroEnEsquina(R, { x: 60, y: 160 }, 1)).toBeNull();
    expect(giroEnEsquina(R, { x: 85, y: 195 }, 2)).toBeNull();
    expect(giroEnEsquina(R, { x: 93, y: 193 }, 2)).toBe("nw");
  });

  it("una esquina exterior tambien gira desde manijaEn", () => {
    expect(manijaEn(R, { x: 92, y: 192 }, 1)).toBe("rotate");
  });
});

describe("puertos y extremos", () => {
  const e = caja("a", "shape", { x: 100, y: 200, width: 80, height: 40 });

  it("los 4 puertos quedan 13 px de pantalla FUERA del borde", () => {
    expect(puertosDe(e, 1).map((q) => [q.id, q.p.x, q.p.y])).toEqual([
      ["n", 140, 187], ["e", 193, 220], ["s", 140, 253], ["w", 87, 220]]);
    expect(puertosDe(e, 2)[1].p).toEqual({ x: 186.5, y: 220 });
  });

  it("puertoEn: 13 px de agarre", () => {
    expect(puertoEn(e, { x: 140, y: 180 }, 1)).toBe("n");
    expect(puertoEn(e, { x: 140, y: 150 }, 1)).toBeNull();
    expect(puertoEn(e, { x: 200, y: 220 }, 1)).toBe("e");
  });

  it("aceptaPuertos: ni conectores ni tinta", () => {
    for (const t of ["shape", "frame", "image", "table", "code", "text", "embed"]) expect(aceptaPuertos(caja("x", t))).toBe(true);
    expect(aceptaPuertos(caja("x", "connector"))).toBe(false);
    expect(aceptaPuertos(caja("x", "ink"))).toBe(false);
  });

  it("cercaDe: puntero a menos de 26 px de pantalla de la caja", () => {
    expect(cercaDe(e, { x: 190, y: 220 }, 1)).toBe(true);
    expect(cercaDe(e, { x: 205, y: 220 }, 1)).toBe(true);
    expect(cercaDe(e, { x: 215, y: 220 }, 1)).toBe(false);
  });

  const conn = caja("c", "connector", {
    points: [{ x: 10, y: 20 }, { x: 50, y: 20 }, { x: 50, y: 80 }], waypoints: [{ x: 50, y: 20 }],
  });
  it("extremos = primero y ultimo de points; codos = waypoints", () => {
    expect(extremosDe(conn)).toEqual([{ cual: "desde", p: { x: 10, y: 20 } }, { cual: "hasta", p: { x: 50, y: 80 } }]);
    expect(codosDe(conn)).toEqual([{ x: 50, y: 20 }]);
    expect(extremosDe(caja("c", "connector", { points: [{ x: 1, y: 1 }] }))).toEqual([]);
  });
  it("extremoEn: 12 px de agarre", () => {
    expect(extremoEn(conn, { x: 15, y: 20 }, 1)).toBe("desde");
    expect(extremoEn(conn, { x: 50, y: 70 }, 1)).toBe("hasta");
    expect(extremoEn(conn, { x: 30, y: 20 }, 1)).toBeNull();
  });
});

describe("que se pinta para una seleccion", () => {
  const a = caja("a", "shape", { x: 0, y: 0, width: 100, height: 50 });
  const b = caja("b", "text", { x: 200, y: 100, width: 40, height: 20 });
  const c = caja("c", "connector", { x: 500, y: 500, width: 10, height: 10 });

  it("el marco cubre la union de todo lo seleccionado, conectores incluidos", () => {
    expect(cajaDeSeleccion([a, b])).toEqual({ x: 0, y: 0, width: 240, height: 120 });
    expect(cajaDeSeleccion([a, c])).toEqual({ x: 0, y: 0, width: 510, height: 510 });
    expect(cajaDeSeleccion([])).toBeNull();
  });

  it("las manijas excluyen los conectores y exigen algo desbloqueado", () => {
    expect(cajaDeManijas([a, b, c])).toEqual({ x: 0, y: 0, width: 240, height: 120 });
    expect(cajaDeManijas([c])).toBeNull();
    expect(cajaDeManijas([caja("l", "shape", { locked: true })])).toBeNull();
    expect(cajaDeManijas([caja("l", "shape", { locked: true }), b])).toEqual({ x: 0, y: 0, width: 240, height: 120 });
  });

  it("seleccionSoloTexto: todos son text (un conector lo rompe)", () => {
    expect(seleccionSoloTexto([b])).toBe(true);
    expect(seleccionSoloTexto([b, caja("t2", "text")])).toBe(true);
    expect(seleccionSoloTexto([b, a])).toBe(false);
    expect(seleccionSoloTexto([b, c])).toBe(false);
    expect(seleccionSoloTexto([])).toBe(false);
  });
});
