import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { conAlfa, mezclar, parsearColor, seParece } from "./color";
import {
  aplicarTrazo, claseConector, colorResaltado, colorTextoBloque, colorTextoParte, colorTintaDe, contornoDe, dashDe, radioDe,
  rampa, rellenoDe, rellenoSeccion, rolDe, temaDe, tintaSobre, tinteDe, trazoConector,
} from "./resolver";
import { temaClaro as C, temaOscuro as O } from "./tokens";

const shape = (extra: Elemento = {}): Elemento => ({ id: "a", type: "shape", ...extra });

describe("color", () => {
  it("lee los cuatro formatos del original y rechaza lo demas", () => {
    expect(parsearColor("#abc")).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parsearColor("#8C27F1")).toEqual({ r: 140, g: 39, b: 241, a: 1 });
    expect(parsearColor("#8C27F11f")!.a).toBeCloseTo(31 / 255, 6);
    expect(parsearColor("rgb(1, 2, 3)")).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(parsearColor("rgba(1,2,3,0.5)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parsearColor("rgb(1,2)")).toBeNull();
    for (const malo of ["rojo", "#12", "#12345", "#zzzzzz", "", "rgba()"]) expect(parsearColor(malo), malo).toBeNull();
  });
  it("mezclar reproduce NSColor.blended medido en el Mac y conAlfa sustituye el alfa", () => {
    expect(mezclar("#000000", 0.5, "#ffffff")).toBe("#929292");
    expect(mezclar("#1b1330", 0.12, "#8c27f1")).toBe("#2c144d");
    expect(mezclar("#241c0d", 0.12, "#ff9101")).toBe("#462d0c");
    expect(mezclar("#f6f0ff", 0.12, "#c9a8f5")).toBe("#f1e8fe");
    expect(mezclar("#ff0000", 0.5, "#00ff00")).toBe("#a19002");
    expect(mezclar("#111a2c", 0.55, "#2f5490")).toBe("#223c67");
    expect(mezclar("#ffffff", 0, "#000000")).toBe("#ffffff");
    expect(mezclar("#ffffff", 1, "#000000")).toBe("#000000");
    expect(conAlfa("#eeeef1", 0.75)).toBe("rgba(238,238,241,0.75)");
  });
  it("seParece: tolerancia 0,04 por canal", () => {
    expect(seParece("#ffffff", "#fafafa")).toBe(true);
    expect(seParece("#ffffff", "#f0f0f0")).toBe(false);
    expect(seParece("rgba(0,0,0,0)", "#ffffff")).toBe(false);
  });
});

describe("temaDe", () => {
  it("devuelve el tema recibido y el claro para cualquier otra cosa", () => {
    expect(temaDe(O)).toBe(O);
    expect(temaDe(undefined)).toBe(C);
    expect(temaDe({ nombre: "x" })).toBe(C);
    expect(temaDe("oscuro")).toBe(C);
  });
});

describe("rol, conector, tinte", () => {
  it("rol desconocido o heredado de Object cae a card; tapa = lienzo", () => {
    expect(rolDe(C, "inventado")).toBe(C.roles.card);
    expect(rolDe(C, "constructor")).toBe(C.roles.card);
    for (const t of [C, O]) {
      const tapa = rolDe(t, "tapa");
      expect(tapa.relleno).toBe(t.lienzo);
      expect(tapa.trazo.grosor).toBe(0);
      expect(tapa.radio).toBe(0);
    }
  });
  it("clase de conector: kind, default flujo, desconocida cae a flujo", () => {
    expect(claseConector({ type: "connector" })).toBe("flujo");
    expect(trazoConector({ type: "connector", kind: "lab" }, O)).toBe(O.aristas.lab);
    expect(trazoConector({ type: "connector", kind: "zzz" }, C)).toBe(C.aristas.flujo);
    expect(trazoConector({ type: "connector", kind: "toString" }, C)).toBe(C.aristas.flujo);
  });
  it("tinte desconocido cae a neutro; rampa: 0 = relleno, 1 = filo, fuera de rango se acota", () => {
    expect(tinteDe("zzz", C)).toBe(C.tintes.neutro);
    expect(rampa("morado", 0, C)).toBe(C.tintes.morado.relleno);
    expect(rampa("morado", 1, C).toLowerCase()).toBe(C.tintes.morado.filo);
    expect(rampa("morado", 9, C)).toBe(rampa("morado", 1, C));
    expect(rampa("zzz", 0.5, C)).toBe(C.roles.card.relleno);
  });
  it("relleno de seccion: con paso numerico usa la rampa, sin paso el tinte", () => {
    expect(rellenoSeccion({ type: "frame", tint: "verde" }, O)).toBe(O.tintes.verde.relleno);
    expect(rellenoSeccion({ type: "frame", tint: "verde", paso: 0.5 }, O)).toBe(rampa("verde", 0.5, O));
    expect(rellenoSeccion({ type: "frame" }, C)).toBe(C.tintes.neutro.relleno);
  });
});

describe("figura: relleno, contorno, radio (Tema.swift:257-310)", () => {
  it("sin nada firmado manda el rol, en los dos temas", () => {
    expect(rellenoDe(shape({ role: "risk" }), C)).toBe("#fdeaea");
    expect(rellenoDe(shape({ role: "risk" }), O)).toBe("#2a1416");
    expect(contornoDe(shape({ role: "risk" }), O)).toEqual({ color: "#ef4444", grosor: 2.5, estilo: "solid" });
    expect(rellenoDe(shape(), C)).toBe("#ffffff");
    expect(radioDe(shape({ role: "tray" }), C)).toBe(20);
  });
  it("un color sin explicit NO cuenta; con explicit gana el literal y el rol no se toca", () => {
    const sin = shape({ role: "risk", color: { fill: "#00ff00", stroke: "#0000ff" } });
    expect(rellenoDe(sin, C)).toBe("#fdeaea");
    expect(contornoDe(sin, C).color).toBe("#dc2626");
    const con = shape({ role: "risk", color: { explicit: true, fill: "#00ff00", stroke: "rgba(0,0,255,0.5)" } });
    expect(rellenoDe(con, C)).toBe("#00ff00");
    expect(contornoDe(con, C).color).toBe("rgba(0,0,255,0.5)");
    expect(C.roles.risk.relleno).toBe("#fdeaea");
  });
  it("un literal ilegible cae al rol", () => {
    expect(rellenoDe(shape({ role: "risk", color: { explicit: true, fill: "rojo" } }), C)).toBe("#fdeaea");
  });
  it("trazo explicit: estilo, grosor y radio; sin explicit se ignora", () => {
    const e = shape({ role: "card", trazo: { explicit: true, style: "dashed", width: 4, radius: 0 } });
    expect(contornoDe(e, C)).toEqual({ color: "#c9c9d1", grosor: 4, estilo: "dashed" });
    expect(radioDe(e, C)).toBe(0);
    const f = shape({ role: "card", trazo: { style: "dashed", width: 4, radius: 0 } });
    expect(contornoDe(f, C).grosor).toBe(1.5);
    expect(radioDe(f, C)).toBe(12);
    expect(contornoDe(shape({ trazo: { explicit: true, width: "3" } }), C).grosor).toBe(3);
  });
  it("territorio (tint sobre shape): relleno del tinte y filo como contorno", () => {
    const e = shape({ role: "card", tint: "ambar" });
    expect(rellenoDe(e, O)).toBe(O.tintes.ambar.relleno);
    expect(contornoDe(e, O).color).toBe(O.tintes.ambar.filo);
    expect(contornoDe(e, O).grosor).toBe(1.5);
    expect(rellenoDe(shape({ tint: "ambar", color: { explicit: true, fill: "#123456" } }), C)).toBe("#123456");
    expect(rellenoDe({ type: "text", role: "card", tint: "ambar" }, C)).toBe("#ffffff");
    expect(rellenoDe(shape({ role: "risk", tint: "zzz" }), C)).toBe("#fdeaea");
  });
  it("marcador usa el tono fuerte (filo) del tinte", () => {
    expect(rellenoDe(shape({ tint: "morado", marcador: true }), C)).toBe(C.tintes.morado.filo);
  });
  it("drawn + territorio: relleno con cuerpo (0,28 claro, 0,10 oscuro) y contorno de 7", () => {
    const e = shape({ role: "drawn", tint: "morado" });
    expect(rellenoDe(e, C)).toBe(mezclar(C.tintes.morado.relleno, 0.28, C.tintes.morado.filo));
    expect(rellenoDe(e, O)).toBe(mezclar(O.tintes.morado.relleno, 0.10, O.tintes.morado.filo));
    expect(contornoDe(e, C)).toEqual({ color: C.tintes.morado.filo, grosor: 7, estilo: "solid" });
    expect(contornoDe(shape({ role: "drawn", tint: "morado", trazo: { explicit: true, width: 2 } }), C).grosor).toBe(2);
  });
  it("drawn sin territorio: relleno transparente", () => {
    expect(rellenoDe(shape({ role: "drawn" }), C)).toBe("rgba(0,0,0,0)");
  });
});

describe("texto y tinta", () => {
  it("color por parte: title, caption, chip, el resto cuerpo; color.text explicit gana", () => {
    const e = shape();
    expect(colorTextoParte("title", e, C)).toBe(C.tituloTexto);
    expect(colorTextoParte({ kind: "caption" }, e, O)).toBe(O.pieTexto);
    expect(colorTextoParte("chip", e, C)).toBe(C.chipTexto);
    for (const k of ["item", "body", "otro"]) expect(colorTextoParte(k, e, C)).toBe(C.cuerpoTexto);
    const rojo = shape({ color: { explicit: true, text: "#ff0000" } });
    for (const k of ["title", "caption", "chip", "item"]) expect(colorTextoParte(k, rojo, C)).toBe("#ff0000");
    expect(colorTextoParte("title", shape({ color: { text: "#ff0000" } }), C)).toBe(C.tituloTexto);
  });
  it("bloque libre usa el color de titulo; resaltado solo con explicit", () => {
    expect(colorTextoBloque({ type: "text" }, O)).toBe(O.tituloTexto);
    expect(colorTextoBloque({ type: "text", color: { explicit: true, text: "#00f" } }, O)).toBe("#0000ff");
    expect(colorResaltado({ type: "text", color: { explicit: true, highlight: "#ffee00" } })).toBe("#ffee00");
    expect(colorResaltado({ type: "text", color: { highlight: "#ffee00" } })).toBeUndefined();
  });
  it("tinta: su color (cadena) o la del tema", () => {
    expect(colorTintaDe({ type: "ink" }, C)).toBe(C.tinta);
    expect(colorTintaDe({ type: "ink" }, O)).toBe(O.tinta);
    expect(colorTintaDe({ type: "ink", color: "#db2777" }, C)).toBe("#db2777");
    expect(colorTintaDe({ type: "ink", color: "no-es-color" }, C)).toBe(C.tinta);
  });
  it("tintaSobre elige la de mayor contraste real, no por umbral", () => {
    expect(tintaSobre("#ffffff")).toBe(C.tituloTexto);
    expect(tintaSobre("#0a0b10")).toBe(O.tituloTexto);
    expect(tintaSobre(C.tintes.neutro.relleno)).toBe(C.tituloTexto);
    expect(tintaSobre(O.tintes.neutro.relleno)).toBe(O.tituloTexto);
    expect(tintaSobre("#8C27F1")).toBe(O.tituloTexto);
  });
});

describe("trazo en el contexto", () => {
  it("dash del original", () => {
    expect(dashDe("solid", 2)).toEqual([]);
    expect(dashDe("dashed", 3)).toEqual([6 * 2.2, 6 * 1.4]);
    expect(dashDe("dotted", 2)).toEqual([0.1, 4 * 1.6]);
  });
  it("aplicarTrazo pone color, grosor y dash; dotted pone punta redonda", () => {
    const ctx = { strokeStyle: "", lineWidth: 0, lineCap: "butt", dash: [] as number[], setLineDash(d: number[]) { this.dash = d; } };
    aplicarTrazo(ctx as never, { color: "#123456", grosor: 3, estilo: "dotted" });
    expect(ctx).toMatchObject({ strokeStyle: "#123456", lineWidth: 3, lineCap: "round", dash: [0.1, 6 * 1.6] });
    aplicarTrazo(ctx as never, { color: "#000000", grosor: 1, estilo: "solid" });
    expect(ctx.dash).toEqual([]);
  });
});
