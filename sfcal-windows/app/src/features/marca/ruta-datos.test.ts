import { describe, expect, it } from "vitest";
import { rutaDeDatos, rutaVisible } from "./ruta-datos";

describe("rutaVisible (A-2.12, A-11.8, D-1.1, D-8.1)", () => {
  it("Windows: la carpeta por defecto se muestra con %APPDATA%", () => {
    expect(rutaVisible("C:\\Users\\Ana\\AppData\\Roaming\\sfcal", "todoist.token")).toBe("%APPDATA%\\sfcal\\todoist.token");
    expect(rutaVisible("C:\\Users\\Ana\\AppData\\Roaming\\sfcal", "token-*.json")).toBe("%APPDATA%\\sfcal\\token-*.json");
  });
  it("Mac: la carpeta por defecto queda como el original, ~/.sfcal", () => {
    expect(rutaVisible("/Users/ana/.sfcal", "todoist.token")).toBe("~/.sfcal/todoist.token");
    expect(rutaVisible("/Users/ana/.sfcal", "token-*.json")).toBe("~/.sfcal/token-*.json");
  });
  it("una carpeta de --local-dir se muestra completa", () => {
    expect(rutaVisible("C:\\Temp\\sfcal-prueba", "todoist.token")).toBe("C:\\Temp\\sfcal-prueba\\todoist.token");
    expect(rutaVisible("C:/Temp/sfcal-prueba/", "todoist.token")).toBe("C:/Temp/sfcal-prueba/todoist.token");
    expect(rutaVisible("/tmp/sfcal-prueba", "todoist.token")).toBe("/tmp/sfcal-prueba/todoist.token");
  });
  it("sin el puente de Tauri queda el texto del original", async () => {
    expect(await rutaDeDatos("todoist.token", "~/.sfcal")).toBe("~/.sfcal/todoist.token");
  });
});
