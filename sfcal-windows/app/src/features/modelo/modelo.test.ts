/// <reference types="node" />
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";

const invocaciones: { cmd: string; args?: unknown }[] = [];
let respuesta: unknown = null;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: unknown) => {
    invocaciones.push({ cmd, args });
    return respuesta;
  },
}));

import {
  a2001, aCache, canWrite, desde2001, desdeCache, DISTANT_PAST_2001, duracion, guardarCache, isObjetivo, leerCache,
  type CalendarInfo, type EstadoCacheJson,
} from "./index";

const carpeta = mkdtempSync(join(tmpdir(), "sfcal-modelo-"));
afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

function fixture(): string {
  const gen = resolve(__dirname, "../../../../datos-ejemplo/generar-fixture.mjs");
  execFileSync(process.execPath, [gen, carpeta]);
  return readFileSync(join(carpeta, "cache", "state.json"), "utf8");
}

describe("fechas en segundos desde 2001 (C-3.8)", () => {
  test("referencias conocidas", () => {
    expect(desde2001(0).toISOString()).toBe("2001-01-01T00:00:00.000Z");
    expect(a2001(new Date("2026-12-09T10:30:00-05:00"))).toBe(818523000);
    expect(desde2001(818523000).getTime()).toBe(Date.parse("2026-12-09T10:30:00-05:00"));
    expect(desde2001(DISTANT_PAST_2001).toISOString()).toBe("0000-12-30T00:00:00.000Z");
  });

  test("ida y vuelta sin pérdida, incluso con microsegundos", () => {
    const casos = [DISTANT_PAST_2001, 0, -0.5, 786997800, 786997800.123, 786997800.123456, 818523000.000001,
      63113904000];
    let s = 20261209;
    for (let i = 0; i < 2000; i++) {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      casos.push((s / 4294967296 - 0.5) * 2e9 + (i % 3 === 0 ? 0 : (s % 1000000) / 1e6));
    }
    for (const c of casos) expect(a2001(desde2001(c))).toBe(c);
  });

  test("un Date modificado se vuelve a calcular", () => {
    const d = desde2001(786997800.123456);
    d.setTime(d.getTime() + 1000);
    expect(a2001(d)).toBe(786997801.123);
  });
});

describe("modelo (C-1)", () => {
  const cal = (summary: string, accessRole: string): CalendarInfo => ({
    id: "c", accountId: "personal", summary, bgColorHex: "#000000", fgColorHex: "#ffffff", accessRole,
    isPrimary: false,
  });
  test("isObjetivo y canWrite", () => {
    expect(isObjetivo(cal("Objetivo de la semana", "owner"))).toBe(true);
    expect(isObjetivo(cal("OBJETIVOS", "owner"))).toBe(true);
    expect(isObjetivo(cal("Mi objetivo", "owner"))).toBe(false);
    expect(["owner", "writer", "reader", "freeBusyReader"].map((r) => canWrite(cal("x", r))))
      .toEqual([true, true, false, false]);
  });
});

describe("caché del fixture de ejemplo", () => {
  test("ida y vuelta: mismos bytes sin campos desconocidos", () => {
    const txt = fixture();
    const w = JSON.parse(txt) as EstadoCacheJson;
    const s = desdeCache(w);
    expect(s.calendars).toHaveLength(5);
    expect(Object.values(s.events).flat()).toHaveLength(40);
    const pendiente = Object.values(s.events).flat().find((e) => e.pending);
    expect(pendiente?.id).toBe("tmp-ejemplo-pendiente");
    expect(pendiente?.start).toBeInstanceOf(Date);
    expect(duracion(pendiente!)).toBe(3600);
    expect(JSON.stringify(aCache(s))).toBe(txt);
  });

  test("ida y vuelta conserva campos desconocidos (raíz, calendario, evento)", () => {
    const w = JSON.parse(fixture()) as EstadoCacheJson;
    w.campoFuturo = { lista: [1, 2.5, "x", null] };
    w.calendars[0].colorId = "7";
    const ev = w.events[w.calendars[0].id][0];
    ev.attendees = [{ email: "a@ejemplo.test" }];
    ev.updated = 786997800.123456;
    w.savedAt = DISTANT_PAST_2001;
    const copia = structuredClone(w);
    expect(aCache(desdeCache(w))).toStrictEqual(copia);
  });

  test("el puente convierte en las dos direcciones", async () => {
    const w = JSON.parse(fixture()) as EstadoCacheJson;
    respuesta = w;
    const s = await leerCache();
    expect(s?.savedAt).toBeInstanceOf(Date);
    await guardarCache(s!);
    const ultima = invocaciones[invocaciones.length - 1];
    expect(ultima.cmd).toBe("guardar_cache");
    expect((ultima.args as { estado: unknown }).estado).toStrictEqual(w);
    respuesta = null;
    expect(await leerCache()).toBeNull();
  });
});
