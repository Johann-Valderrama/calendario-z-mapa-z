import { describe, expect, it } from "vitest";
import { ayudaSync, etiquetaSync } from "./insignia";

const t0 = new Date("2026-12-09T15:30:00Z");
const mas = (s: number) => new Date(t0.getTime() + s * 1000);

describe("etiquetaSync (A-11.15)", () => {
  it("sincronizando y error no miran el reloj", () => {
    expect(etiquetaSync({ estado: "syncing" }, t0, mas(500))).toBe("sincronizando…");
    expect(etiquetaSync({ estado: "error", mensaje: "x" }, t0, mas(500))).toBe("sync con error");
  });
  it("ok sin último sync es una raya", () => {
    expect(etiquetaSync({ estado: "ok", fecha: t0 }, null, t0)).toBe("—");
  });
  it("tramos: < 3 s, < 60 s, minutos", () => {
    const ok = { estado: "ok", fecha: t0 } as const;
    expect(etiquetaSync(ok, t0, mas(0))).toBe("sync ahora");
    expect(etiquetaSync(ok, t0, mas(2.9))).toBe("sync ahora");
    expect(etiquetaSync(ok, t0, mas(3))).toBe("sync hace 3s");
    expect(etiquetaSync(ok, t0, mas(59.9))).toBe("sync hace 59s");
    expect(etiquetaSync(ok, t0, mas(60))).toBe("sync hace 1m");
    expect(etiquetaSync(ok, t0, mas(185))).toBe("sync hace 3m");
  });
  it("un último sync en el futuro (reloj atrasado) se lee como ahora", () => {
    expect(etiquetaSync({ estado: "ok", fecha: t0 }, mas(10), t0)).toBe("sync ahora");
  });
});

describe("ayudaSync (A-11.16)", () => {
  it("mensaje de error o texto fijo", () => {
    expect(ayudaSync({ estado: "error", mensaje: "sin red" })).toBe("sin red");
    expect(ayudaSync({ estado: "syncing" })).toBe("Sync incremental con Google cada 10s");
  });
});
