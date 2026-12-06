import { afterEach, describe, expect, test } from "vitest";
import { almacenMemoria, appDePrueba } from "../app/pruebas";
import { fijarReloj } from "../app";
import {
  activarTema, alternarTema, aplicarTema, colorDeHex, colorPrioridad, colorTituloEvento, COLOR_ACENTO, COLOR_PRIORIDAD,
  FUENTE_MONO, FUENTE_SISTEMA, paletaDe, PALETA_CLARA, PALETA_OSCURA, SOBRE_ACENTO, SOBRE_ORO, sombraOverlay,
  variablesDeTema, velo, type RaizTema,
} from "./index";

afterEach(() => fijarReloj(null));

const OSCURA_ESPERADA = {
  bg: "#09090b", surface: "#0d0d12", card: "#1a1a1e", border: "#2c2c34", borderTop: "#42424c", grid: "#1c1c22",
  textPrimary: "#f7f8f8", textSecondary: "#d4d4d8", textMuted: "#a1a1aa", accent: "#8C27F1", gold: "#ff9101",
  ok: "#3fb27f", bad: "#e0484d",
};
const CLARA_ESPERADA = {
  bg: "#faf6ef", surface: "#ffffff", card: "#ffffff", border: "#e2dccf", borderTop: "#efe9dd", grid: "#ebe5d8",
  textPrimary: "#1c1c22", textSecondary: "#45454d", textMuted: "#8a8a92", accent: "#8C27F1", gold: "#cc7301",
  ok: "#2f9268", bad: "#c53a3f",
};
const VARIABLES_OSCURO: Record<string, string> = {
  "--sf-bg": "#09090b", "--sf-surface": "#0d0d12", "--sf-card": "#1a1a1e", "--sf-border": "#2c2c34",
  "--sf-border-top": "#42424c", "--sf-grid": "#1c1c22", "--sf-text-primary": "#f7f8f8",
  "--sf-text-secondary": "#d4d4d8", "--sf-text-muted": "#a1a1aa", "--sf-accent": "#8C27F1", "--sf-gold": "#ff9101",
  "--sf-ok": "#3fb27f", "--sf-bad": "#e0484d", "--sf-on-accent": "#f7f8f8", "--sf-on-gold": "#09090b",
  "--sf-prio-4": "#d1453b", "--sf-prio-3": "#eb8909", "--sf-prio-2": "#246fe0", "--sf-prio-1": "#8C27F1",
  "--sf-velo": "rgba(0, 0, 0, 0.45)", "--sf-sombra-overlay": "0 10px 30px rgba(0, 0, 0, 0.55)",
  "--sf-font": '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  "--sf-font-mono": 'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace',
};
const VARIABLES_CLARO: Record<string, string> = {
  ...VARIABLES_OSCURO,
  "--sf-bg": "#faf6ef", "--sf-surface": "#ffffff", "--sf-card": "#ffffff", "--sf-border": "#e2dccf",
  "--sf-border-top": "#efe9dd", "--sf-grid": "#ebe5d8", "--sf-text-primary": "#1c1c22",
  "--sf-text-secondary": "#45454d", "--sf-text-muted": "#8a8a92", "--sf-gold": "#cc7301", "--sf-ok": "#2f9268",
  "--sf-bad": "#c53a3f", "--sf-velo": "rgba(0, 0, 0, 0.25)", "--sf-sombra-overlay": "0 10px 30px rgba(0, 0, 0, 0.25)",
};

describe("tokens = Theme.swift (A-13.2, A-13.3)", () => {
  test("paleta oscura: 13 tokens exactos", () => {
    expect(Object.keys(PALETA_OSCURA).sort()).toEqual(Object.keys(OSCURA_ESPERADA).sort());
    for (const [k, v] of Object.entries(OSCURA_ESPERADA)) expect(PALETA_OSCURA[k as keyof typeof PALETA_OSCURA], k).toBe(v);
  });
  test("paleta clara: 13 tokens exactos", () => {
    expect(Object.keys(PALETA_CLARA).sort()).toEqual(Object.keys(CLARA_ESPERADA).sort());
    for (const [k, v] of Object.entries(CLARA_ESPERADA)) expect(PALETA_CLARA[k as keyof typeof PALETA_CLARA], k).toBe(v);
  });
  test("paletaDe elige por tema", () => {
    expect(paletaDe(true)).toBe(PALETA_OSCURA);
    expect(paletaDe(false)).toBe(PALETA_CLARA);
  });
  test("prioridades (A-13.4, D-11.1) y textos sobre acento y oro (A-13.5)", () => {
    expect(COLOR_PRIORIDAD[4]).toBe("#d1453b");
    expect(COLOR_PRIORIDAD[3]).toBe("#eb8909");
    expect(COLOR_PRIORIDAD[2]).toBe("#246fe0");
    expect(COLOR_ACENTO).toBe("#8C27F1");
    expect([colorPrioridad(4), colorPrioridad(3), colorPrioridad(2), colorPrioridad(1), colorPrioridad(0), colorPrioridad(9)])
      .toEqual(["#d1453b", "#eb8909", "#246fe0", "#8C27F1", "#8C27F1", "#8C27F1"]);
    expect(SOBRE_ACENTO).toBe("#f7f8f8");
    expect(SOBRE_ORO).toBe("#09090b");
  });
  test("sombra de overlays (A-13.8) y velo (A-14.1, D-8.3)", () => {
    expect(sombraOverlay(true)).toBe("0 10px 30px rgba(0, 0, 0, 0.55)");
    expect(sombraOverlay(false)).toBe("0 10px 30px rgba(0, 0, 0, 0.25)");
    expect(velo(true)).toBe("rgba(0, 0, 0, 0.45)");
    expect(velo(false)).toBe("rgba(0, 0, 0, 0.25)");
  });
  test("fuentes de Windows con respaldo", () => {
    expect(FUENTE_SISTEMA).toBe('"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif');
    expect(FUENTE_MONO).toBe('ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace');
  });
});

describe("variables CSS", () => {
  test("oscuro: todas y solo esas", () => {
    expect(variablesDeTema(true)).toEqual(VARIABLES_OSCURO);
  });
  test("claro: todas y solo esas", () => {
    expect(variablesDeTema(false)).toEqual(VARIABLES_CLARO);
  });
});

describe("color (Theme.swift:5-45)", () => {
  test("colorDeHex normaliza y un hex que no tiene 6 caracteres es gris 50 % (A-13.6)", () => {
    expect(colorDeHex("#8C27F1")).toBe("#8c27f1");
    expect(colorDeHex("8C27F1")).toBe("#8c27f1");
    expect(colorDeHex("  #ff9101\t")).toBe("#ff9101");
    for (const malo of ["", "#", "#abc", "#12345", "#1234567", "rojo"]) expect(colorDeHex(malo), malo).toBe("#808080");
  });
  test("título de evento en oscuro: 55 % hacia blanco", () => {
    expect(colorTituloEvento("#8C27F1", true)).toBe("#cb9ef9");
    expect(colorTituloEvento("#246fe0", true)).toBe("#9cbef1");
    expect(colorTituloEvento("#000000", true)).toBe("#8c8c8c");
    expect(colorTituloEvento("#ffffff", true)).toBe("#ffffff");
  });
  test("título de evento en claro: 42 % hacia negro", () => {
    expect(colorTituloEvento("#8C27F1", false)).toBe("#51178c");
    expect(colorTituloEvento("#246fe0", false)).toBe("#154082");
    expect(colorTituloEvento("#ffffff", false)).toBe("#949494");
    expect(colorTituloEvento("#000000", false)).toBe("#000000");
  });
  test("sin hex de 6 caracteres: #f7f8f8 (oscuro) o #1c1c22 (claro), A-5.25", () => {
    expect(colorTituloEvento("#abc", true)).toBe("#f7f8f8");
    expect(colorTituloEvento("", false)).toBe("#1c1c22");
  });
});

function raizFalsa(): RaizTema & { vars: Record<string, string> } {
  const vars: Record<string, string> = {};
  return { vars, style: { setProperty: (n, v) => void (vars[n] = v), colorScheme: "" }, dataset: {} };
}

describe("aplicación a la raíz (A-13.1, A-13.7)", () => {
  test("aplicarTema pone variables, data-tema y color-scheme", () => {
    const r = raizFalsa();
    aplicarTema(r, false);
    expect(r.vars).toEqual(VARIABLES_CLARO);
    expect([r.dataset.tema, r.style.colorScheme]).toEqual(["claro", "light"]);
    aplicarTema(r, true);
    expect(r.vars).toEqual(VARIABLES_OSCURO);
    expect([r.dataset.tema, r.style.colorScheme]).toEqual(["oscuro", "dark"]);
  });
  test("activarTema: arranca con la preferencia, la sigue y la limpieza deja de seguirla", async () => {
    const almacen = almacenMemoria({ prefs: { ...(await almacenMemoria().leerPreferencias()), dark: false } });
    const app = await appDePrueba(almacen);
    const r = raizFalsa();
    const quitar = activarTema(app, r);
    expect(r.dataset.tema).toBe("claro");
    expect(r.vars["--sf-bg"]).toBe("#faf6ef");
    await app.preferencias.cambiar({ dark: true });
    expect(r.dataset.tema).toBe("oscuro");
    expect(r.vars["--sf-bg"]).toBe("#09090b");
    await app.preferencias.cambiar({ hourHeight: 80 });
    expect(r.dataset.tema).toBe("oscuro");
    quitar();
    await app.preferencias.cambiar({ dark: false });
    expect(r.dataset.tema).toBe("oscuro");
  });
  test("alternarTema invierte dark y lo guarda (clave dark de prefs)", async () => {
    const almacen = almacenMemoria();
    const app = await appDePrueba(almacen);
    const r = raizFalsa();
    activarTema(app, r);
    expect(app.preferencias.actual.dark).toBe(true);
    await alternarTema(app);
    expect(app.preferencias.actual.dark).toBe(false);
    expect(r.dataset.tema).toBe("claro");
    expect(almacen.prefsGuardadas[almacen.prefsGuardadas.length - 1]?.dark).toBe(false);
    await alternarTema(app);
    expect(r.dataset.tema).toBe("oscuro");
    expect(almacen.prefsGuardadas[almacen.prefsGuardadas.length - 1]?.dark).toBe(true);
  });
});
