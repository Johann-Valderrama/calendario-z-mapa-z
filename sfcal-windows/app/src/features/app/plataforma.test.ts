import { afterEach, describe, expect, test, vi } from "vitest";
import { casa, desdeTeclado, parsearCombo } from "./atajos";
import { etiquetaTecla, forzarPlataforma, plataforma, textoCombo } from "./plataforma";

afterEach(() => {
  forzarPlataforma(null);
  vi.unstubAllGlobals();
});

function pulsar(key: string, mods: { ctrl?: boolean; meta?: boolean; shift?: boolean } = {}) {
  vi.stubGlobal("document", { activeElement: null });
  const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key;
  return desdeTeclado({
    key, code, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, shiftKey: !!mods.shift, altKey: false, repeat: false,
    getModifierState: () => false,
  } as unknown as KeyboardEvent);
}
const combo = (s: string, ev: ReturnType<typeof pulsar>) => casa(parsearCombo(s), ev, false);

describe("plataforma y regla de modificador", () => {
  test("sin navegador es Windows, un navegador de Mac es Mac, y se puede forzar", () => {
    vi.stubGlobal("navigator", undefined);
    expect(plataforma()).toBe("windows");
    vi.stubGlobal("navigator", { platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" });
    expect(plataforma()).toBe("mac");
    vi.stubGlobal("navigator", { platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(plataforma()).toBe("windows");
    forzarPlataforma("mac");
    expect(plataforma()).toBe("mac");
  });

  test("Mac: ⌘+N casa con Ctrl+N y la Control física no", () => {
    forzarPlataforma("mac");
    expect(combo("Ctrl+N", pulsar("n", { meta: true }))).toBe(true);
    expect(combo("Ctrl+N", pulsar("n", { ctrl: true }))).toBe(false);
    expect(combo("Ctrl+Shift+T", pulsar("t", { meta: true, shift: true }))).toBe(true);
    expect(combo("N", pulsar("n", { meta: true }))).toBe(false);
  });

  test("Windows: Ctrl+N casa y ⌘ (Meta) no", () => {
    forzarPlataforma("windows");
    expect(combo("Ctrl+N", pulsar("n", { ctrl: true }))).toBe(true);
    expect(combo("Ctrl+N", pulsar("n", { meta: true }))).toBe(false);
  });

  test("etiquetas: Mac con símbolos, Windows igual", () => {
    expect(textoCombo("Ctrl+Shift+B", "mac")).toBe("⌘⇧B");
    expect(textoCombo("Ctrl+/", "mac")).toBe("⌘/");
    expect(textoCombo("Ctrl+Shift+B", "windows")).toBe("Ctrl+Shift+B");
    expect(etiquetaTecla("-", "mac")).toBe("−");
    expect(etiquetaTecla("-", "windows")).toBe("-");
  });
});
