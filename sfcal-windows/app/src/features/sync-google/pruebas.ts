/// <reference types="node" />
import { appDePrueba, almacenMemoria, cacheDelFixture, type AlmacenMemoria } from "../app/pruebas";
import type { App } from "../app";
import { aCache } from "../modelo";
import type { TransporteGoogle } from "./cliente";
import { prefijo } from "./errores";
import { calendariosDeCache, crearServidorGoogleFalso, geventosDeCache, type ServidorGoogleFalso } from "./servidor-google-falso.mjs";
import { SyncGoogle } from "./sync";

export type { ServidorGoogleFalso };

export interface LlaveDePrueba {
  client_id: string;
  client_secret: string;
  refresh_token: string;
}

export const LLAVES_FIXTURE: Record<string, LlaveDePrueba> = Object.fromEntries(
  ["personal", "trabajo"].map((c) => [c, {
    client_id: `FAKE-client-id-${c}.apps.ejemplo.test`,
    client_secret: "FAKE-client-secret-no-es-real",
    refresh_token: `FAKE-refresh-token-${c}-no-es-real`,
  }]),
);

const escapar = (v: string) => Array.from(new TextEncoder().encode(v), (b) => {
  const c = String.fromCharCode(b);
  return /[A-Za-z0-9]/.test(c) ? c : `%${b.toString(16).toUpperCase().padStart(2, "0")}`;
}).join("");

export interface TransporteDePrueba {
  transporte: TransporteGoogle;
  refrescos: () => number;
}

export function transporteDePrueba(base: string, llaves: Record<string, LlaveDePrueba>): TransporteDePrueba {
  const accesos = new Map<string, { token: string; vence: number }>();
  const candados = new Map<string, Promise<unknown>>();
  let refrescos = 0;
  const token = (cuenta: string): Promise<string> => {
    const p = (candados.get(cuenta) ?? Promise.resolve()).catch(() => undefined).then(() => tokenSinCandado(cuenta));
    candados.set(cuenta, p);
    return p;
  };
  const tokenSinCandado = async (cuenta: string): Promise<string> => {
    const a = accesos.get(cuenta);
    if (a && a.vence > performance.now() + 60_000) return a.token;
    const l = llaves[cuenta];
    if (!l) throw { tipo: "sin-token", mensaje: cuenta };
    refrescos++;
    const r = await fetch(`${base}token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `client_id=${l.client_id}&client_secret=${l.client_secret}&refresh_token=${l.refresh_token}&grant_type=refresh_token`,
    }).catch((e: unknown) => { throw { tipo: "red", mensaje: String(e) }; });
    const texto = await r.text();
    if (r.status !== 200) {
      throw { tipo: "auth", mensaje: `refresh ${cuenta} fallo (HTTP ${r.status}): ${prefijo(texto.split(l.client_secret).join("<oculto>").split(l.refresh_token).join("<oculto>"), 160)}` };
    }
    const j = JSON.parse(texto) as { access_token: string; expires_in: number };
    accesos.set(cuenta, { token: j.access_token, vence: performance.now() + j.expires_in * 1000 });
    return j.access_token;
  };
  const transporte: TransporteGoogle = async (p) => {
    const acceso = await token(p.cuenta);
    const q = p.query.map(([n, v]) => `${n}=${escapar(v)}`).join("&");
    const r = await fetch(`${base}calendar/v3/${p.ruta}${q ? `?${q}` : ""}`, {
      method: p.metodo,
      headers: { Authorization: `Bearer ${acceso}`, ...(p.cuerpo === undefined ? {} : { "Content-Type": "application/json" }) },
      body: p.cuerpo === undefined ? undefined : JSON.stringify(p.cuerpo),
    }).catch((e: unknown) => { throw { tipo: "red", mensaje: String(e) }; });
    return { estado: r.status, cuerpo: (await r.text()).split(acceso).join("<oculto>") };
  };
  return { transporte, refrescos: () => refrescos };
}

export interface EntornoSync {
  app: App;
  almacen: AlmacenMemoria;
  srv: ServidorGoogleFalso;
  sync: SyncGoogle;
  t: TransporteDePrueba;
  cerrar(): Promise<void>;
}

export async function entornoSync(o: { sinCache?: boolean; expiresIn?: number } = {}): Promise<EntornoSync> {
  const json = aCache(cacheDelFixture());
  const almacen = almacenMemoria(o.sinCache ? { cache: null } : {});
  const app = await appDePrueba(almacen);
  const srv = await crearServidorGoogleFalso({
    cuentas: LLAVES_FIXTURE, calendarios: calendariosDeCache(json), eventos: geventosDeCache(json), expiresIn: o.expiresIn,
  });
  const t = transporteDePrueba(srv.base, LLAVES_FIXTURE);
  const sync = new SyncGoogle(app.tienda, app.fechas.zona, t.transporte);
  return { app, almacen, srv, sync, t, cerrar: () => srv.cerrar() };
}
