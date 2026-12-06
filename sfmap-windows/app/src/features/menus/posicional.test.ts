import { describe, expect, it } from "vitest";
import type { Atajo } from "../lienzo";
import { soloPorPosicion, type TeclaPlana } from "./posicional";

const atajo = (id: string, combo: string | string[]): Atajo => ({ id, combo, accion: () => undefined });
const ATAJOS = [
  atajo("acercar", ["Ctrl+=", "Ctrl++"]), atajo("alejar", ["Ctrl+-", "Ctrl+_"]), atajo("hoja", "Ctrl+/"), atajo("atras", "Ctrl+["),
  atajo("copiar", "Ctrl+C"), atajo("todo", "*"),
];
const tecla = (key: string, code: string, extra: Partial<TeclaPlana> = {}): TeclaPlana =>
  ({ key, code, metaKey: true, ctrlKey: false, shiftKey: false, altKey: false, repeat: false, ...extra });

describe("⌘ con teclado latino: solo el caracter manda (3h, A-2.x, Lienzo.swift:2331-2336)", () => {
  it("codigo 27 (apostrofo, code Minus) no es '-': lo deja pasar al menu", () => {
    expect(soloPorPosicion(tecla("'", "Minus"), ATAJOS)).toBe(true);
  });
  it("codigo 44 (key '-', code Slash) casa por caracter: sigue siendo alejar", () => {
    expect(soloPorPosicion(tecla("-", "Slash"), ATAJOS)).toBe(false);
  });
  it("codigo 24 ('¿', code Equal) tampoco acerca; codigo 30 ('+', code BracketRight) si", () => {
    expect(soloPorPosicion(tecla("¿", "Equal"), ATAJOS)).toBe(true);
    expect(soloPorPosicion(tecla("+", "BracketRight"), ATAJOS)).toBe(false);
  });
  it("teclado americano: key y code coinciden, nada cambia", () => {
    expect(soloPorPosicion(tecla("-", "Minus"), ATAJOS)).toBe(false);
    expect(soloPorPosicion(tecla("/", "Slash"), ATAJOS)).toBe(false);
  });
  it("sin ⌘, con letras o con teclas con nombre no se toca", () => {
    expect(soloPorPosicion(tecla("'", "Minus", { metaKey: false }), ATAJOS)).toBe(false);
    expect(soloPorPosicion(tecla("с", "KeyC"), ATAJOS)).toBe(false);
    expect(soloPorPosicion(tecla("Dead", "BracketLeft"), ATAJOS)).toBe(false);
  });
  it("un atajo '*' no esconde el caso", () => {
    expect(soloPorPosicion(tecla("'", "Minus"), [atajo("todo", "*"), atajo("alejar", "Ctrl+-")])).toBe(true);
  });
});
