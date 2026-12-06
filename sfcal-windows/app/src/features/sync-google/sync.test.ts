import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import type { CalEvent } from "../modelo";
import { entornoSync, LLAVES_FIXTURE, transporteDePrueba, type EntornoSync } from "./pruebas";
import { SyncGoogle } from "./sync";

const CAL = {
  personal: "personal@ejemplo.test",
  gimnasio: "gimnasio-ficticio@group.calendar.google.com",
  objetivo: "objetivo-semana-ficticio@group.calendar.google.com",
  trabajo: "trabajo@ejemplo.test",
  festivos: "es.co#holiday@group.v.calendar.google.com",
};
const AHORA = new Date("2026-12-09T10:30:00-05:00");

let entornos: EntornoSync[] = [];
afterEach(async () => {
  fijarReloj(null);
  await Promise.all(entornos.map((e) => e.cerrar()));
  entornos = [];
});
async function entorno(o?: Parameters<typeof entornoSync>[0]) {
  const e = await entornoSync(o);
  entornos.push(e);
  return e;
}
const ids = (l: readonly CalEvent[] | undefined) => (l ?? []).map((e) => e.id);
const deEventos = (e: EntornoSync) => e.srv.peticiones.filter((p) => p.ruta.endsWith("/events"));
const calDe = (ruta: string) => decodeURIComponent(ruta.split("/")[4]);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PATRON_3A = /refresh (\S+) fallo \(HTTP (\d{3})\)/g;

describe("primer sync completo (sin caché)", () => {
  it("refreshCalendars arma la lista de C-8.5 a C-8.7 y syncAll pide la ventana de C-2.15 de cada calendario", async () => {
    const e = await entorno({ sinCache: true });
    const t = e.app.tienda;
    expect([t.carga, t.calendars.length, t.health.estado]).toEqual(["sin-cache", 0, "syncing"]);
    await e.sync.syncAll();
    expect(e.almacen.guardadas.length).toBe(0);
    expect(deEventos(e).length).toBe(0);
    expect(t.calendars.map((c) => `${c.accountId}/${c.summary}`)).toEqual([
      "personal/Personal", "personal/Gimnasio", "personal/Objetivo de la semana", "trabajo/Principal", "trabajo/Festivos en Colombia",
    ]);
    e.srv.modo.tamPagina = 4;
    await e.sync.syncAll();
    const ventana = deEventos(e);
    const primeras = ventana.filter((p) => !p.consulta.pageToken);
    expect(primeras.length).toBe(5);
    for (const p of primeras) {
      expect(p.consulta).toMatchObject({ singleEvents: "true", showDeleted: "true", maxResults: "2500", timeMin: "2026-09-10T05:00:00Z", timeMax: "2028-01-13T05:00:00Z" });
      expect(p.consulta.syncToken).toBeUndefined();
      expect(p.query).toContain("timeMin=2026%2D09%2D10T05%3A00%3A00Z");
    }
    expect(ventana.some((p) => p.consulta.pageToken)).toBe(true);
    expect(ventana.find((p) => p.ruta.includes("holiday"))?.ruta).toBe("/calendar/v3/calendars/es.co%23holiday%40group.v.calendar.google.com/events");
    expect(t.totalEventos()).toBe(39);
    expect(ids(t.eventsByCalendar[CAL.trabajo])).not.toContain("tmp-ejemplo-pendiente");
    for (const cal of Object.values(CAL)) expect(t.syncTokens[cal]).toMatch(/^st:/);
    expect(t.health).toEqual({ estado: "ok", fecha: AHORA });
    expect(t.lastSyncAt).toEqual(AHORA);
    expect(e.almacen.guardadas.length).toBe(1);
    const g = e.almacen.guardadas[0];
    expect(Object.keys(g.syncTokens).sort()).toEqual(Object.values(CAL).sort());
    expect(g.savedAt).toEqual(AHORA);
    for (const l of Object.values(t.eventsByCalendar)) expect([...l].sort((a, b) => a.start.getTime() - b.start.getTime() || (a.id < b.id ? -1 : 1))).toEqual(l);
  });
});

describe("sync incremental", () => {
  it("alta, cambio y borrado (cancelled) llegan por delta; un delta vacío no toca la lista (C-8.12, C-8.13, C-8.16)", async () => {
    const e = await entorno({ sinCache: true });
    const t = e.app.tienda;
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    const antesGim = t.eventsByCalendar[CAL.gimnasio];
    e.srv.poner(CAL.personal, { id: "nuevo-3b", summary: "Evento nuevo", start: { dateTime: "2026-12-10T20:00:00Z" }, end: { dateTime: "2026-12-10T21:00:00Z" } });
    e.srv.poner(CAL.personal, { id: "lejano", summary: "Fuera de ventana", start: { dateTime: "2031-01-01T15:00:00Z" }, end: { dateTime: "2031-01-01T16:00:00Z" } });
    e.srv.cambiar(CAL.trabajo, "ev008", { summary: "Revisión de sprint (movida)", start: { dateTime: "2026-12-09T21:00:00Z" }, end: { dateTime: "2026-12-09T22:00:00Z" } });
    e.srv.borrar(CAL.personal, "ev011");
    const n = e.srv.peticiones.length;
    await e.sync.syncAll();
    const nuevas = e.srv.peticiones.slice(n);
    expect(nuevas.length).toBe(5);
    for (const p of nuevas) {
      expect(p.consulta.syncToken).toMatch(/^st:/);
      expect(p.consulta.timeMin).toBeUndefined();
      expect(p.consulta).toMatchObject({ singleEvents: "true", showDeleted: "true", maxResults: "2500" });
    }
    expect(t.event("nuevo-3b")?.summary).toBe("Evento nuevo");
    expect(t.event("lejano")?.start.toISOString()).toBe("2031-01-01T15:00:00.000Z");
    expect(t.event("ev008")?.summary).toBe("Revisión de sprint (movida)");
    expect(t.event("ev008")?.start.toISOString()).toBe("2026-12-09T21:00:00.000Z");
    expect(t.event("ev011")).toBeNull();
    expect(t.eventsByCalendar[CAL.gimnasio]).toBe(antesGim);
    expect(ids(t.events(new Date("2026-12-10T12:00:00-05:00")))).toContain("nuevo-3b");
  });
});

describe("410 Gone", () => {
  it("borra el syncToken sin contar como fallo y el ciclo siguiente pide la ventana completa (C-8.17)", async () => {
    const e = await entorno();
    const t = e.app.tienda;
    expect(t.syncTokens[CAL.personal]).toBe("FAKE-synctoken-personal");
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    expect(t.syncTokens[CAL.personal]).toBeUndefined();
    expect(t.syncTokens[CAL.trabajo]).toBeUndefined();
    expect(t.syncTokens[CAL.gimnasio]).toMatch(/^st:/);
    expect(t.health.estado).toBe("ok");
    expect(ids(t.eventsByCalendar[CAL.trabajo])).toContain("tmp-ejemplo-pendiente");
    expect(e.almacen.guardadas[e.almacen.guardadas.length - 1]?.syncTokens[CAL.personal]).toBeUndefined();
    const n = e.srv.peticiones.length;
    await e.sync.syncAll();
    const ventanas = e.srv.peticiones.slice(n).filter((p) => p.consulta.timeMin).map((p) => calDe(p.ruta)).sort();
    expect(ventanas).toEqual([CAL.personal, CAL.trabajo].sort());
    expect(t.syncTokens[CAL.personal]).toMatch(/^st:/);
    expect(ids(t.eventsByCalendar[CAL.trabajo])).not.toContain("tmp-ejemplo-pendiente");
    e.srv.invalidarSync(CAL.gimnasio);
    await e.sync.syncAll();
    expect([t.syncTokens[CAL.gimnasio], t.health.estado]).toEqual([undefined, "ok"]);
  });
});

describe("syncTokens de calendarios que ya no están (M8b1-3)", () => {
  const FANTASMA = "borrado@ejemplo.test";

  it("refreshCalendars quita el syncToken de un calendario que Google ya no lista y conserva los demás", async () => {
    const e = await entorno();
    const t = e.app.tienda;
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    await e.sync.syncAll();
    t.aplicarSync({ syncTokens: { ...t.syncTokens, [FANTASMA]: "st:borrado:1" } });
    expect(Object.keys(t.syncTokens)).toHaveLength(6);
    await e.sync.refreshCalendars();
    expect(Object.keys(t.syncTokens).sort()).toEqual(Object.values(CAL).sort());
  });

  it("si una cuenta no respondió la lista queda incompleta y no se poda nada", async () => {
    const e = await entorno();
    const t = e.app.tienda;
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    await e.sync.syncAll();
    t.aplicarSync({ syncTokens: { ...t.syncTokens, [FANTASMA]: "st:borrado:1" } });
    e.srv.modo.rechazar = (p) => (p.ruta.endsWith("/calendarList") && p.cuenta === "trabajo" ? { estado: 503, cuerpo: { error: { code: 503 } } } : null);
    await e.sync.refreshCalendars();
    expect(t.syncTokens[FANTASMA]).toBe("st:borrado:1");
    expect(t.syncTokens[CAL.personal]).toMatch(/^st:/);
  });
});

describe("403 y 429", () => {
  it("se acumulan como '<calendario>: HTTP <c>: …', los demás siguen y se reintenta en el ciclo siguiente sin espera creciente (C-8.18, C-8.19)", async () => {
    const e = await entorno({ sinCache: true });
    const t = e.app.tienda;
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    const okAntes = t.lastSyncAt;
    const cuerpo403 = { error: { code: 403, message: "Rate Limit Exceeded", errors: [{ reason: "rateLimitExceeded" }] } };
    e.srv.modo.rechazar = (p) =>
      p.ruta.includes("gimnasio") ? { estado: 403, cuerpo: cuerpo403 } : p.ruta.includes("trabajo%40") ? { estado: 429, cuerpo: "Too Many Requests" } : null;
    e.srv.poner(CAL.personal, { id: "sigue", summary: "Sigue", start: { dateTime: "2026-12-11T15:00:00Z" } });
    const gim = t.eventsByCalendar[CAL.gimnasio];
    const tokenGim = t.syncTokens[CAL.gimnasio];
    fijarReloj(new Date("2026-12-09T10:31:00-05:00"));
    await e.sync.syncAll();
    expect(t.health).toEqual({ estado: "error", mensaje: expect.stringMatching(/^(Gimnasio|Principal): HTTP (403|429): .* · (Gimnasio|Principal): HTTP (403|429): /) });
    const m = (t.health as { mensaje: string }).mensaje;
    expect(m).toContain(`Gimnasio: HTTP 403: ${JSON.stringify(cuerpo403)}`);
    expect(m).toContain("Principal: HTTP 429: Too Many Requests");
    expect(t.lastSyncAt).toEqual(okAntes);
    expect(t.eventsByCalendar[CAL.gimnasio]).toBe(gim);
    expect(t.syncTokens[CAL.gimnasio]).toBe(tokenGim);
    expect(t.event("sigue")).not.toBeNull();
    expect(e.almacen.guardadas.length).toBe(2);
    e.srv.modo.rechazar = null;
    await e.sync.syncAll();
    expect(t.health).toEqual({ estado: "ok", fecha: new Date("2026-12-09T10:31:00-05:00") });
  });
});

describe("token de acceso", () => {
  it("se refresca al vencer (a menos de 60 s) y se reusa mientras tanto, uno por cuenta (C-5.9, C-8.21)", async () => {
    const e = await entorno({ sinCache: true, expiresIn: 61 });
    await e.sync.refreshCalendars();
    expect(e.t.refrescos()).toBe(2);
    await e.sync.syncAll();
    expect(e.t.refrescos()).toBe(2);
    await esperar(1100);
    await e.sync.syncAll();
    expect(e.t.refrescos()).toBe(4);
    for (const p of deEventos(e)) {
      const cal = calDe(p.ruta);
      expect(p.cuenta).toBe([CAL.trabajo, CAL.festivos].includes(cal) ? "trabajo" : "personal");
    }
  });

  it("un refresco rechazado da el texto de C-5.10 que abre la reconexión de 3a, y la cuenta caída pierde sus calendarios (C-8.8, C-8.9)", async () => {
    const e = await entorno({ sinCache: true });
    const t = e.app.tienda;
    await e.sync.refreshCalendars();
    await e.sync.syncAll();
    e.srv.vencerAccesos();
    e.srv.modo.rechazar = (p) =>
      p.ruta === "/token" && p.cuerpo.includes("client_id=FAKE-client-id-personal")
        ? { estado: 400, cuerpo: { error: "invalid_grant", error_description: "Token has been expired or revoked." } }
        : null;
    await esperar(0);
    await e.sync.syncAll();
    expect((t.health as { mensaje: string }).mensaje).toContain("Personal: HTTP 401: ");
    const e2 = await entorno({ sinCache: true });
    await e2.sync.refreshCalendars();
    await e2.sync.syncAll();
    e2.srv.modo.rechazar = e.srv.modo.rechazar;
    const s2 = new SyncGoogle(e2.app.tienda, e2.app.fechas.zona, transporteDePrueba(e2.srv.base, LLAVES_FIXTURE).transporte);
    await s2.syncAll();
    const msg = (e2.app.tienda.health as { mensaje: string }).mensaje;
    expect(msg).toContain('Personal: auth: refresh personal fallo (HTTP 400): {"error":"invalid_grant","error_description":"Token has been expired or revoked."}');
    expect(msg.split(" · ").length).toBe(3);
    const coincidencias = [...msg.matchAll(PATRON_3A)].map((m) => [m[1], m[2]]);
    expect(coincidencias[0]).toEqual(["personal", "400"]);
    expect(msg).not.toContain("FAKE-client-secret");
    expect(msg).not.toContain("FAKE-refresh-token");
    await s2.refreshCalendars();
    const t2 = e2.app.tienda;
    expect(t2.calendars.map((c) => c.accountId)).toEqual(["trabajo", "trabajo"]);
    expect(t2.health).toEqual({ estado: "error", mensaje: expect.stringMatching(/^personal@ejemplo\.test: auth: refresh personal fallo \(HTTP 400\): /) });
    expect(t2.eventsByCalendar[CAL.personal]?.length).toBeGreaterThan(0);
  });
});

describe("varias cuentas y paralelo", () => {
  it("los 5 calendarios de las 2 cuentas se piden a la vez (C-8.11)", async () => {
    const e = await entorno({ sinCache: true });
    await e.sync.refreshCalendars();
    let enVuelo = 0;
    let maximo = 0;
    e.srv.modo.retener = async (p) => {
      if (!p.ruta.endsWith("/events")) return;
      maximo = Math.max(maximo, ++enVuelo);
      await esperar(80);
      enVuelo--;
    };
    await e.sync.syncAll();
    expect(maximo).toBe(5);
  });

  it("un calendario de una cuenta sin token no se pide (el original no tiene cliente para ella)", async () => {
    const e = await entorno();
    const t = e.app.tienda;
    t.aplicarSync({ calendars: [...t.calendars, { id: "huerfano", accountId: "sin-archivo", summary: "Huérfano", bgColorHex: "#000000", fgColorHex: "#ffffff", accessRole: "owner", isPrimary: false }] });
    await e.sync.syncAll();
    expect(e.srv.peticiones.some((p) => p.ruta.includes("huerfano"))).toBe(false);
    expect(t.health.estado).toBe("ok");
  });
});

describe("bucle (C-8.1, C-8.2)", () => {
  it("refreshCalendars primero, después syncAll y una espera fija entre vueltas; se detiene", async () => {
    const e = await entorno();
    const parar = e.sync.iniciar({ esperaMs: 60 });
    expect(e.sync.iniciar()).toBe(parar);
    await esperar(400);
    parar();
    const vueltas = e.almacen.guardadas.length;
    expect(e.srv.peticiones[0].ruta).toBe("/token");
    expect(e.srv.peticiones.find((p) => p.ruta.startsWith("/calendar"))?.ruta).toBe("/calendar/v3/users/me/calendarList");
    expect(e.srv.peticiones.filter((p) => p.ruta.endsWith("calendarList")).length).toBe(2);
    expect(vueltas).toBeGreaterThanOrEqual(3);
    await esperar(200);
    const tras = e.almacen.guardadas.length;
    expect(tras - vueltas).toBeLessThanOrEqual(1);
    await esperar(200);
    expect(e.almacen.guardadas.length).toBe(tras);
  });
});
