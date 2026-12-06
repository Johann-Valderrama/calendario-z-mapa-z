/// <reference types="node" />
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { desdeCache, type CalAccount, type EstadoCache, type EstadoCacheJson, type Preferencias } from "../modelo";
import { crearDateKit } from "../fechas";
import { crearApp, type App } from "./app";
import { PREFERENCIAS_POR_DEFECTO, type AlmacenPreferencias } from "./preferencias";
import { fijarReloj } from "./reloj";
import type { AlmacenTienda } from "./tienda";

export const AHORA_EJEMPLO = "2026-12-09T10:30:00-05:00";
export const ZONA_EJEMPLO = "America/Bogota";
export const fechasEjemplo = () => crearDateKit(ZONA_EJEMPLO);

let json: string | null = null;

export function cacheDelFixture(): EstadoCache {
  if (json === null) {
    const dir = mkdtempSync(join(tmpdir(), "sfcal-app-"));
    try {
      execFileSync(process.execPath, [resolve(__dirname, "../../../../datos-ejemplo/generar-fixture.mjs"), dir]);
      json = readFileSync(join(dir, "cache", "state.json"), "utf8");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return desdeCache(JSON.parse(json) as EstadoCacheJson);
}

export interface AlmacenMemoria extends AlmacenTienda, AlmacenPreferencias {
  cache: EstadoCache | null | Error;
  prefs: Preferencias | Error;
  guardadas: EstadoCache[];
  prefsGuardadas: Preferencias[];
  falloGuardar: string | null;
}

export function almacenMemoria(o: Partial<Pick<AlmacenMemoria, "cache" | "prefs">> = {}): AlmacenMemoria {
  const a: AlmacenMemoria = {
    cache: o.cache === undefined ? cacheDelFixture() : o.cache,
    prefs: o.prefs ?? { ...PREFERENCIAS_POR_DEFECTO, taskDurations: {} },
    guardadas: [],
    prefsGuardadas: [],
    falloGuardar: null,
    async leerCache() {
      if (a.cache instanceof Error) throw a.cache;
      return a.cache;
    },
    async guardarCache(e) {
      if (a.falloGuardar) throw new Error(a.falloGuardar);
      a.guardadas.push(e);
    },
    async listarCuentas(): Promise<CalAccount[]> {
      return [{ id: "personal", email: "personal@ejemplo.test" }, { id: "trabajo", email: "trabajo@ejemplo.test" }];
    },
    async todoistDisponible() {
      return true;
    },
    async leerPreferencias() {
      if (a.prefs instanceof Error) throw a.prefs;
      return a.prefs;
    },
    async guardarPreferencias(p) {
      a.prefsGuardadas.push(p);
    },
  };
  return a;
}

export async function appDePrueba(almacen = almacenMemoria()): Promise<App> {
  fijarReloj(new Date(AHORA_EJEMPLO));
  return crearApp({ fechas: fechasEjemplo(), almacen });
}
