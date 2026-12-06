import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

let llamadas: unknown[][] = [];
let responder: (...a: unknown[]) => Promise<unknown> = async () => undefined;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...a: unknown[]) => { llamadas.push(a); return responder(...a); },
}));

const nube = await import("./index");

const COMANDOS = [
  "listar", "abrir", "version", "crear", "guardar", "renombrar_pagina", "mover_pagina", "borrar_pagina",
  "crear_carpeta", "renombrar_carpeta", "mover_carpeta", "borrar_carpeta",
];

beforeEach(() => {
  llamadas = [];
  nube.fijarModo({ tipo: "local" });
});

describe("modo de la biblioteca (SPEC B-2.1, B-2.11)", () => {
  it("sin configuracion todo va a la biblioteca local y a ninguna otra parte", () => {
    for (const c of [...COMANDOS, "rutas"]) expect(nube.destinoComando(c, { tipo: "local" })).toBe(`biblioteca_${c}`);
    expect(nube.esLocal()).toBe(true);
    expect(nube.usaNube()).toBe(false);
    expect(nube.avisoDeArranque()).toBeNull();
  });

  it("con la nube completa las operaciones van al plugin nube y las rutas siguen siendo locales", () => {
    const m = { tipo: "nube", anfitrion: "x.supabase.co" } as const;
    for (const c of COMANDOS) expect(nube.destinoComando(c, m)).toBe(`plugin:nube|${c}`);
    expect(nube.destinoComando("rutas", m)).toBe("biblioteca_rutas");
    expect(nube.esLocal(m)).toBe(false);
    expect(nube.usaNube(m)).toBe(true);
    expect(nube.avisoDeArranque(m)).toBeNull();
  });

  it("con la nube a medias muestra el error y NINGUN comando cae a la biblioteca local", () => {
    const m = { tipo: "incompleta", problema: "Completa MC_SUPABASE_URL, MC_SUPABASE_KEY y MC_USER_ID (UUID) en %APPDATA%\\sfmap\\env, o usa --local." } as const;
    for (const c of COMANDOS) expect(nube.destinoComando(c, m)).toBe(`plugin:nube|${c}`);
    expect(nube.esLocal(m)).toBe(false);
    expect(nube.usaNube(m)).toBe(false);
    expect(nube.avisoDeArranque(m)).toBe(`⚠︎ ${m.problema}`);
  });

  it("iniciarNube lee el modo UNA vez y lo deja fijado para destinoComando", async () => {
    responder = async () => ({ tipo: "nube", anfitrion: "x.supabase.co" });
    expect(await nube.iniciarNube()).toEqual({ tipo: "nube", anfitrion: "x.supabase.co" });
    expect(llamadas).toEqual([["plugin:nube|modo"]]);
    expect(nube.destinoComando("listar")).toBe("plugin:nube|listar");
  });

  it("si el plugin no contesta la app sigue en local", async () => {
    responder = async () => { throw new Error("plugin no registrado"); };
    expect(await nube.iniciarNube()).toEqual({ tipo: "local" });
    expect(nube.destinoComando("listar")).toBe("biblioteca_listar");
  });

  it("el MRR se pide al plugin y llega crudo", async () => {
    responder = async () => ({ filas: [{ date: "2026-12-04", mrr_cents: 100, active_subs: 2 }], fallo: null });
    expect((await nube.leerMrr()).filas?.length).toBe(1);
    expect(llamadas).toEqual([["plugin:nube|mrr"]]);
  });
});

describe("esquema Supabase (SPEC B-1.11)", () => {
  const sql = readFileSync(new URL("./esquema.sql", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const rust = readFileSync(new URL("../../../src-tauri/src/nube/paginas.rs", import.meta.url), "utf8");

  const columnas = (tabla: string): string[] => {
    const cuerpo = new RegExp(`create table if not exists public\\.${tabla} \\(([\\s\\S]*?)\\n\\);`).exec(sql)![1];
    return cuerpo.split("\n").map((l) => l.trim().split(" ")[0]).filter((c) => /^[a-z_]+$/.test(c));
  };

  it("define las dos tablas con las columnas del original", () => {
    expect(columnas("draw_folders")).toEqual(["id", "user_id", "name", "parent_id", "created_at"]);
    expect(columnas("draw")).toEqual(["page_id", "user_id", "name", "folder_id", "page_elements", "agent_version", "is_deleted", "settings", "created_at", "updated_at"]);
  });

  it("deja el RLS activo y no crea politicas", () => {
    expect(sql).toContain("alter table public.draw enable row level security;");
    expect(sql).toContain("alter table public.draw_folders enable row level security;");
    expect(sql).not.toMatch(/create policy/i);
  });

  it("toda columna que pide el cliente Rust existe en el esquema", () => {
    const conocidas = new Set([...columnas("draw"), ...columnas("draw_folders")]);
    const pedidas = new Set<string>();
    for (const m of rust.matchAll(/select=([a-z_,]+)/g)) m[1].split(",").forEach((c) => pedidas.add(c));
    for (const m of rust.matchAll(/([a-z_]+)=eq\./g)) pedidas.add(m[1]);
    for (const m of rust.matchAll(/order=([a-z_]+)/g)) pedidas.add(m[1]);
    expect([...pedidas].filter((c) => !conocidas.has(c))).toEqual([]);
    expect(pedidas.size).toBeGreaterThan(8);
  });
});

describe("clasificarFalloNube", () => {
  it("4xx es rechazo con su HTTP, 429 es límite con su espera y io solo es incierto con la nube", () => {
    expect(nube.clasificarFalloNube({ codigo: "rechazo", message: "x", mensaje: "HTTP 422: no vale" }, "nube")).toEqual({ tipo: "rechazo", http: 422, aviso: "HTTP 422: no vale" });
    expect(nube.clasificarFalloNube({ codigo: "limite", mensaje: "HTTP 429: la nube limitó las peticiones; reintentar en 7 s. {}" }, "nube")).toMatchObject({ tipo: "limite", reintentarEnS: 7 });
    expect(nube.clasificarFalloNube({ codigo: "io", mensaje: "HTTP 503" }, "nube")).toEqual({ tipo: "incierto", aviso: "HTTP 503" });
    expect(nube.clasificarFalloNube({ codigo: "io", mensaje: "disco lleno" }, "local")).toBeNull();
    expect(nube.clasificarFalloNube({ codigo: "conflicto", mensaje: "v2" }, "nube")).toBeNull();
  });
});
