import { afterEach, describe, expect, test, vi } from "vitest";
import { forzarPlataforma, plataforma, teclasPara } from ".";

afterEach(() => { forzarPlataforma(null); vi.unstubAllGlobals(); });

describe("plataforma", () => {
  test("lee el navegador y se puede forzar", () => {
    vi.stubGlobal("navigator", undefined);
    expect(plataforma()).toBe("windows");
    vi.stubGlobal("navigator", { platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh)" });
    expect(plataforma()).toBe("windows");
    vi.stubGlobal("window", {});
    expect(plataforma()).toBe("mac");
    vi.stubGlobal("navigator", { platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0)" });
    expect(plataforma()).toBe("windows");
    forzarPlataforma("mac");
    expect(plataforma()).toBe("mac");
  });

  test("rotulos: Windows igual, Mac con simbolos", () => {
    expect(teclasPara("Ctrl+Shift+Z", "windows")).toBe("Ctrl+Shift+Z");
    expect(teclasPara("Ctrl+Mayús+Z", "mac")).toBe("⌘⇧Z");
    expect(teclasPara("Ctrl + Z / Ctrl + Mayús + Z", "mac")).toBe("⌘Z / ⌘⇧Z");
    expect(teclasPara("Deshacer  Ctrl+Z", "mac")).toBe("Deshacer  ⌘Z");
    expect(teclasPara("Ctrl + clic para abrirlo", "mac")).toBe("⌘ + clic para abrirlo");
    expect(teclasPara("Ctrl + rueda para acercarte · T cambia el tema", "mac")).toBe("⌘ + rueda para acercarte · T cambia el tema");
    expect(teclasPara("Alt + arrastrar", "mac")).toBe("⌥ + arrastrar");
    expect(teclasPara("Ctrl + / Ctrl −", "mac")).toBe("⌘+ / ⌘−");
    expect(teclasPara("Ctrl+/", "mac")).toBe("⌘/");
    expect(teclasPara("Alt+F4", "mac")).toBe("⌘Q");
    expect(teclasPara("Mayús + 1", "mac")).toBe("⇧1");
  });
});
