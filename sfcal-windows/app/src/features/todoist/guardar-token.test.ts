import { describe, expect, test, vi } from "vitest";

const invocaciones: { cmd: string; args?: unknown }[] = [];
let fallo: unknown = null;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: unknown) => {
    invocaciones.push({ cmd, args });
    if (fallo !== null) throw fallo;
    return null;
  },
}));

import { guardarTokenTodoist } from "./guardar-token";

describe("guardarTokenTodoist", () => {
  test("llama al comando de Rust con el token y nada más", async () => {
    await guardarTokenTodoist("FAKE-token-inventado");
    expect(invocaciones).toEqual([{ cmd: "guardar_token_todoist", args: { token: "FAKE-token-inventado" } }]);
  });

  test("un rechazo de Rust (texto) llega como Error con ese texto", async () => {
    fallo = "El token está vacío. Qué hacer: copia tu token de Todoist y pégalo de nuevo.";
    await expect(guardarTokenTodoist("")).rejects.toThrow("Qué hacer: copia tu token");
    fallo = null;
  });

  test("un rechazo sin texto usa un mensaje que dice qué hacer, sin el token", async () => {
    fallo = { raro: true };
    const e = await guardarTokenTodoist("FAKE-secreto-xyz").catch((x: Error) => x);
    expect((e as Error).message).toContain("Qué hacer");
    expect((e as Error).message).not.toContain("FAKE-secreto-xyz");
    fallo = null;
  });
});
