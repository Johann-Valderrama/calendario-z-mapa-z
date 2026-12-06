import { describe, expect, it } from "vitest";
import { activarSonda, lineaRueda, lineaTecla, mascara, type Salida } from "./sonda";

const tecla = (o: Partial<KeyboardEventInit> & { key: string; code: string }) =>
  Object.assign(new Event("keydown"), { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...o });

function banco(valor: string | null) {
  const lineas: string[] = [];
  const salida: Salida = { entorno: async () => valor, escribir: async (l) => { lineas.push(l); } };
  return { lineas, salida, destino: new EventTarget() };
}

describe("sonda del dial", () => {
  it("escribe las lineas con el formato del original", () => {
    expect(lineaTecla({ key: "]", code: "BracketRight", shiftKey: false, ctrlKey: false, altKey: false, metaKey: false })).toBe("TECLA ']' code=BracketRight mods=0");
    expect(lineaTecla({ key: "A", code: "KeyA", shiftKey: true, ctrlKey: false, altKey: true, metaKey: false })).toBe(`TECLA 'a' code=KeyA mods=${(1 << 17) | (1 << 19)}`);
    expect(lineaTecla({ key: "Enter", code: "Enter", shiftKey: false, ctrlKey: false, altKey: false, metaKey: false })).toBe("TECLA '' code=Enter mods=0");
    expect(lineaRueda({ deltaX: -3, deltaY: 12, deltaMode: 0 })).toBe("DIAL dx=3 dy=-12 precis=true fase=0");
    expect(mascara({ shiftKey: true, ctrlKey: true, altKey: true, metaKey: true })).toBe((1 << 17) | (1 << 18) | (1 << 19) | (1 << 20));
  });

  it("con la variable puesta registra teclas sin Ctrl ni Meta y toda la rueda", async () => {
    const { lineas, salida, destino } = banco("1");
    const quitar = await activarSonda(salida, destino);
    destino.dispatchEvent(tecla({ key: "[", code: "BracketLeft" }));
    destino.dispatchEvent(tecla({ key: "s", code: "KeyS", ctrlKey: true }));
    destino.dispatchEvent(tecla({ key: "s", code: "KeyS", metaKey: true }));
    destino.dispatchEvent(Object.assign(new Event("wheel"), { deltaX: 0, deltaY: -100, deltaMode: 0 }));
    await Promise.resolve();
    expect(lineas).toEqual(["TECLA '[' code=BracketLeft mods=0", "DIAL dx=0 dy=100 precis=true fase=0"]);
    quitar();
    destino.dispatchEvent(tecla({ key: "x", code: "KeyX" }));
    expect(lineas).toHaveLength(2);
  });

  it("sin la variable no se engancha ni registra nada", async () => {
    for (const v of [null, undefined as unknown as null]) {
      const { lineas, salida, destino } = banco(v);
      await activarSonda(salida, destino);
      destino.dispatchEvent(tecla({ key: "x", code: "KeyX" }));
      destino.dispatchEvent(Object.assign(new Event("wheel"), { deltaX: 1, deltaY: 1, deltaMode: 0 }));
      expect(lineas).toEqual([]);
    }
  });

  it("si Rust no responde (arnes sin Tauri) no registra nada", async () => {
    const lineas: string[] = [];
    const salida: Salida = { entorno: async () => { throw new Error("sin Tauri"); }, escribir: async (l) => { lineas.push(l); } };
    const destino = new EventTarget();
    await activarSonda(salida, destino);
    destino.dispatchEvent(tecla({ key: "x", code: "KeyX" }));
    expect(lineas).toEqual([]);
  });
});
