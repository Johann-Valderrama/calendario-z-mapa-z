import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { fechasEjemplo } from "../app/pruebas";
import type { CalEvent } from "../modelo";
import { cuerpoFechas, cuerpoParchar } from "./cuerpos";
import { entornoEscrituras, type EntornoEscrituras } from "./pruebas";
import { crearRemotoGoogle } from "./remoto";
import type { PeticionRegistrada } from "./servidor-escrituras-falso.mjs";

const CAL = {
  personal: "personal@ejemplo.test",
  gimnasio: "gimnasio-ficticio@group.calendar.google.com",
  trabajo: "trabajo@ejemplo.test",
  festivos: "es.co#holiday@group.v.calendar.google.com",
};
const kit = fechasEjemplo();
const iso = (d: Date) => d.toISOString().replace(".000Z", "Z");
const Z = "America/Bogota";

let entornos: EntornoEscrituras[] = [];
afterEach(async () => {
  fijarReloj(null);
  await Promise.all(entornos.map((e) => e.cerrar()));
  entornos = [];
});
async function entorno(): Promise<EntornoEscrituras> {
  const e = await entornoEscrituras();
  entornos.push(e);
  return e;
}
async function alDia(e: EntornoEscrituras) {
  await e.sync.syncAll();
  await e.sync.syncAll();
}
const escrituras = (e: EntornoEscrituras): PeticionRegistrada[] => e.srv.escrituras();
const cuerpo = (p: PeticionRegistrada) => JSON.parse(p.cuerpo);
const ev = (e: EntornoEscrituras, id: string) => e.app.tienda.event(id);
const lista = (e: EntornoEscrituras, cal: string) => (e.app.tienda.eventsByCalendar[cal] ?? []).map((x: CalEvent) => x.id);
const rechazar500 = (e: EntornoEscrituras, cuando: (p: PeticionRegistrada) => boolean = () => true) => {
  e.srv.modoEscritura.rechazar = (p) => (cuando(p) ? { estado: 500, cuerpo: { error: { code: 500, message: "Backend Error" } } } : null);
};

describe("cuerpo de fechas (C-2.17)", () => {
  it("con hora: dateTime UTC con Z y timeZone IANA del sistema", () => {
    expect(cuerpoFechas(kit, kit.fecha(2026, 12, 10, 14), kit.fecha(2026, 12, 10, 15, 30), false)).toEqual({
      start: { dateTime: "2026-12-10T19:00:00Z", timeZone: Z },
      end: { dateTime: "2026-12-10T20:30:00Z", timeZone: Z },
    });
  });
  it("todo el día: date local y fin = max(fin, inicio + 1 día)", () => {
    const s = kit.fecha(2026, 12, 10, 14);
    expect(cuerpoFechas(kit, s, s, true)).toEqual({ start: { date: "2026-12-10" }, end: { date: "2026-12-11" } });
    expect(cuerpoFechas(kit, kit.fecha(2026, 12, 10, 23, 30), kit.fecha(2026, 12, 13), true)).toEqual({ start: { date: "2026-12-10" }, end: { date: "2026-12-13" } });
  });
});

describe("crear (C-10.3 a C-10.7, C-6.10, C-6.16)", () => {
  it("pinta el borrador tmp- pendiente, manda el POST exacto y lo reemplaza por el evento real de Google", async () => {
    const e = await entorno();
    const t = e.app.tienda;
    const antes = t.totalEventos();
    const op = e.app.escrituras.crearEvento({
      calendarId: CAL.personal, title: "Cena", start: kit.fecha(2026, 12, 10, 19), end: kit.fecha(2026, 12, 10, 20),
      isAllDay: false, description: "", location: "La Mesa",
    });
    const draft = t.events(kit.fecha(2026, 12, 10)).find((x) => x.summary === "Cena")!;
    expect([draft.id.startsWith("tmp-"), draft.pending, draft.notes, draft.location]).toEqual([true, true, undefined, "La Mesa"]);
    expect(e.app.preferencias.actual.defaultCalendar).toBe(CAL.personal);
    await op;
    const [p] = escrituras(e);
    expect([p.metodo, p.ruta, p.query, p.contentType, p.cuenta]).toEqual(["POST", "/calendar/v3/calendars/personal%40ejemplo.test/events", "", "application/json", "personal"]);
    expect(p.autorizacion).toMatch(/^Bearer ya29\.falso-personal-/);
    expect(cuerpo(p)).toEqual({
      start: { dateTime: "2026-12-11T00:00:00Z", timeZone: Z }, end: { dateTime: "2026-12-11T01:00:00Z", timeZone: Z },
      summary: "Cena", location: "La Mesa",
    });
    const g = e.srv.eventos(CAL.personal).find((x) => x.summary === "Cena")!;
    const real = ev(e, g.id as string)!;
    expect(t.event(draft.id)).toBeNull();
    expect(t.totalEventos()).toBe(antes + 1);
    expect([real.pending, real.start.toISOString(), real.end.toISOString(), real.location, real.etag]).toEqual([false, "2026-12-11T00:00:00.000Z", "2026-12-11T01:00:00.000Z", "La Mesa", g.etag]);
    expect(t.banner).toBeNull();
    expect(e.syncsPedidos()).toBe(0);
  });

  it("título vacío = \"(sin título)\" en el cuerpo; todo el día con fin = inicio manda el día siguiente", async () => {
    const e = await entorno();
    const s = kit.fecha(2026, 12, 10, 14);
    await e.app.escrituras.crearEvento({ calendarId: CAL.gimnasio, title: "", start: s, end: s, isAllDay: true });
    const b = cuerpo(escrituras(e)[0]);
    expect(b).toEqual({ start: { date: "2026-12-10" }, end: { date: "2026-12-11" }, summary: "(sin título)" });
    const real = e.app.tienda.events(kit.fecha(2026, 12, 10)).find((x) => x.summary === "(sin título)")!;
    expect([real.isAllDay, real.start.getTime(), real.end.getTime(), real.pending]).toEqual([true, kit.fecha(2026, 12, 10).getTime(), kit.fecha(2026, 12, 11).getTime(), false]);
  });

  it("con repetición e invitados: los manda, pide sync, y el delta trae las instancias (la serie del insert se queda)", async () => {
    const e = await entorno();
    await alDia(e);
    await e.app.escrituras.crearEvento({
      calendarId: CAL.trabajo, title: "Retro", start: kit.fecha(2026, 12, 10, 16), end: kit.fecha(2026, 12, 10, 17), isAllDay: false,
      recurrence: ["RRULE:FREQ=WEEKLY"], attendees: ["ana@ejemplo.test", "luis@ejemplo.test"],
    });
    const b = cuerpo(escrituras(e)[0]);
    expect([b.recurrence, b.attendees]).toEqual([["RRULE:FREQ=WEEKLY"], [{ email: "ana@ejemplo.test" }, { email: "luis@ejemplo.test" }]]);
    expect(e.syncsPedidos()).toBe(1);
    await e.sync.syncAll();
    const serie = [...e.srv.series.keys()][0];
    const ids = lista(e, CAL.trabajo);
    expect(ids).toContain(`${serie}_20261210T210000Z`);
    expect(ids).toContain(`${serie}_20261217T210000Z`);
    expect(e.app.tienda.event(`${serie}_20261217T210000Z`)!.recurringEventId).toBe(serie);
    expect(ids).toContain(serie);
  });

  it("si Google rechaza: quita el borrador, banner exacto de C-10.7; el calendario ya quedó recordado", async () => {
    const e = await entorno();
    rechazar500(e);
    const antes = e.app.tienda.totalEventos();
    await e.app.escrituras.crearEvento({ calendarId: CAL.gimnasio, title: "Pesas extra", start: kit.fecha(2026, 12, 10, 7), end: kit.fecha(2026, 12, 10, 8), isAllDay: false });
    expect(e.app.tienda.totalEventos()).toBe(antes);
    expect(e.app.tienda.banner).toBe('No se pudo crear "Pesas extra": HTTP 500: {"error":{"code":500,"message":"Backend Error"}}');
    expect(e.app.preferencias.actual.defaultCalendar).toBe(CAL.gimnasio);
  });

  it("sin cliente para la cuenta no hace nada (C-10.3)", async () => {
    const e = await entorno();
    e.sync.clienteDe = () => null;
    await e.app.escrituras.crearEvento({ calendarId: CAL.personal, title: "X", start: kit.fecha(2026, 12, 10, 7), end: kit.fecha(2026, 12, 10, 8), isAllDay: false });
    expect([escrituras(e).length, e.app.preferencias.actual.defaultCalendar]).toEqual([0, null]);
  });
});

describe("mover (C-10.8 a C-10.11, C-6.11)", () => {
  it("pinta pendiente, PATCH solo con start/end y confirma con lo que devuelve Google", async () => {
    const e = await entorno();
    const orig = ev(e, "ev008")!;
    let soltar!: () => void;
    e.srv.modo.retener = (p) => (p.metodo === "PATCH" ? new Promise<void>((ok) => (soltar = ok)) : null);
    const op = e.app.escrituras.moverEvento(orig, kit.fecha(2026, 12, 10, 15, 30), kit.fecha(2026, 12, 10, 16, 30));
    const pend = ev(e, "ev008")!;
    expect([pend.pending, pend.start.getTime()]).toEqual([true, kit.fecha(2026, 12, 10, 15, 30).getTime()]);
    await e.app.escrituras.moverEvento(pend, kit.fecha(2026, 12, 11, 9), kit.fecha(2026, 12, 11, 10));
    while (!soltar) await new Promise((r) => setTimeout(r, 5));
    soltar();
    await op;
    const [p] = escrituras(e);
    expect([p.metodo, p.ruta, p.contentType]).toEqual(["PATCH", "/calendar/v3/calendars/trabajo%40ejemplo.test/events/ev008", "application/json"]);
    expect(cuerpo(p)).toEqual({ start: { dateTime: "2026-12-10T20:30:00Z", timeZone: Z }, end: { dateTime: "2026-12-10T21:30:00Z", timeZone: Z } });
    expect(escrituras(e).length).toBe(1);
    const real = ev(e, "ev008")!;
    expect([real.pending, iso(real.start), real.summary, real.etag === orig.etag]).toEqual([false, "2026-12-10T20:30:00Z", "Revisión de sprint", false]);
    expect(e.srv.evento(CAL.trabajo, "ev008")!.start).toEqual({ dateTime: "2026-12-10T15:30:00-05:00", timeZone: Z });
  });

  it("un evento de todo el día manda date (C-10.9 tipo según isAllDay)", async () => {
    const e = await entorno();
    await e.app.escrituras.moverEvento(ev(e, "ev006")!, kit.fecha(2026, 12, 14), kit.fecha(2026, 12, 17));
    expect(cuerpo(escrituras(e)[0])).toEqual({ start: { date: "2026-12-14" }, end: { date: "2026-12-17" } });
    expect(e.srv.evento(CAL.personal, "ev006")!.end).toEqual({ date: "2026-12-17" });
  });

  it("calendario de solo lectura: se intenta, Google responde 403, vuelve atrás con el banner de C-10.11", async () => {
    const e = await entorno();
    const orig = ev(e, "ev004")!;
    await e.app.escrituras.moverEvento(orig, kit.fecha(2026, 12, 9), kit.fecha(2026, 12, 10));
    expect(escrituras(e).map((p) => p.metodo)).toEqual(["PATCH"]);
    const vuelto = ev(e, "ev004")!;
    expect([vuelto.pending, vuelto.start.getTime()]).toEqual([false, orig.start.getTime()]);
    expect(e.app.tienda.banner).toBe(
      'Google rechazó mover "Día de la Inmaculada Concepción": HTTP 403: {"error":{"errors":[{"domain":"calendar","reason":"requiredAccessLevel","message":"You need to have writer access to this calendar."}],"code":403,"message":"You need to have writer access to this calendar."}}',
    );
  });

  it("recurrente: el PATCH va al id de la instancia y solo ella cambia en Google", async () => {
    const e = await entorno();
    await e.app.escrituras.moverEvento(ev(e, "ev002")!, kit.fecha(2026, 12, 9, 8, 15), kit.fecha(2026, 12, 9, 8, 45));
    expect(escrituras(e)[0].ruta).toBe("/calendar/v3/calendars/trabajo%40ejemplo.test/events/ev002");
    expect(e.srv.evento(CAL.trabajo, "ev002")!.start).toEqual({ dateTime: "2026-12-09T08:15:00-05:00", timeZone: Z });
    expect(e.srv.evento(CAL.trabajo, "ev001")!.start).toEqual({ dateTime: "2026-12-07T13:00:00Z" });
    expect(ev(e, "ev002")!.recurringEventId).toBe("standup-rec");
  });
});

describe("evento que Google ya borró (M8b1-1)", () => {
  it("mover: Google contesta 200 con status=cancelled, se revierte y el banner de C-10.11 dice que ya no existe", async () => {
    const e = await entorno();
    const orig = ev(e, "ev009")!;
    e.srv.borrar(CAL.personal, "ev009");
    await e.app.escrituras.moverEvento(orig, kit.fecha(2026, 12, 11, 9), kit.fecha(2026, 12, 11, 10));
    expect(escrituras(e).map((p) => p.metodo)).toEqual(["PATCH"]);
    expect(e.app.tienda.banner).toBe('Google rechazó mover "Llamada con el banco": el evento ya no existe en Google');
    const vuelto = ev(e, "ev009")!;
    expect([vuelto.pending, vuelto.start.getTime()]).toEqual([false, orig.start.getTime()]);
    expect(e.srv.evento(CAL.personal, "ev009")!.status).toBe("cancelled");
  });

  it("editar: mismo rechazo con el banner de C-10.15", async () => {
    const e = await entorno();
    const orig = ev(e, "ev009")!;
    e.srv.borrar(CAL.personal, "ev009");
    await e.app.escrituras.actualizarEvento(orig, { title: "Llamada", start: orig.start, end: orig.end, calendarId: CAL.personal });
    expect(e.app.tienda.banner).toBe('Google rechazó el cambio en "Llamada": el evento ya no existe en Google');
    expect([ev(e, "ev009")!.summary, ev(e, "ev009")!.pending]).toEqual(["Llamada con el banco", false]);
  });
});

describe("PATCH que cambia el tipo del evento (M8b2-2)", () => {
  const remotoDe = (e: EntornoEscrituras) => crearRemotoGoogle({ cliente: (c) => e.sync.clienteDe(c), fechas: e.app.fechas });
  const alAire = (eraTodoElDia?: boolean) => ({
    calendarId: CAL.personal, accountId: "personal", eventId: "ev006", start: kit.fecha(2026, 12, 14, 9), end: kit.fecha(2026, 12, 14, 10), isAllDay: false,
    ...(eraTodoElDia === undefined ? {} : { eraTodoElDia }),
  });

  it("de todo el día a con hora anula `date`; sin decir el tipo anterior Google real (el falso) responde 400", async () => {
    const e = await entorno();
    await expect(remotoDe(e).parchar(alAire())).rejects.toThrow(/HTTP 400/);
    await remotoDe(e).parchar(alAire(true));
    expect(cuerpo(escrituras(e)[1])).toEqual({
      start: { dateTime: "2026-12-14T14:00:00Z", timeZone: Z, date: null }, end: { dateTime: "2026-12-14T15:00:00Z", timeZone: Z, date: null },
    });
    expect(e.srv.evento(CAL.personal, "ev006")!.start).toEqual({ dateTime: "2026-12-14T09:00:00-05:00", timeZone: Z });
  });

  it("de con hora a todo el día anula dateTime y timeZone", async () => {
    const e = await entorno();
    await remotoDe(e).parchar({ ...alAire(false), eventId: "ev011", calendarId: CAL.personal, isAllDay: true, start: kit.fecha(2026, 12, 14), end: kit.fecha(2026, 12, 15) });
    expect(cuerpo(escrituras(e)[0])).toEqual({
      start: { date: "2026-12-14", dateTime: null, timeZone: null }, end: { date: "2026-12-15", dateTime: null, timeZone: null },
    });
    expect(e.srv.evento(CAL.personal, "ev011")!.start).toEqual({ date: "2026-12-14" });
  });

  it("si el tipo no cambia el cuerpo queda como siempre", () => {
    expect(cuerpoParchar(kit, { start: kit.fecha(2026, 12, 14), end: kit.fecha(2026, 12, 15), isAllDay: true, eraTodoElDia: true })).toEqual({
      start: { date: "2026-12-14" }, end: { date: "2026-12-15" },
    });
  });
});

describe("editar (C-10.12 a C-10.16)", () => {
  it("PATCH con summary, start, end y solo los campos pasados (\"\" borra)", async () => {
    const e = await entorno();
    const orig = ev(e, "ev011")!;
    await e.app.escrituras.actualizarEvento(orig, {
      title: "Dentista (control)", start: orig.start, end: kit.fecha(2026, 12, 10, 11), calendarId: CAL.personal, description: "", location: "Consultorio 4",
    });
    const [p] = escrituras(e);
    expect([p.metodo, p.ruta]).toEqual(["PATCH", "/calendar/v3/calendars/personal%40ejemplo.test/events/ev011"]);
    expect(cuerpo(p)).toEqual({
      start: { dateTime: "2026-12-10T14:30:00Z", timeZone: Z }, end: { dateTime: "2026-12-10T16:00:00Z", timeZone: Z },
      summary: "Dentista (control)", description: "", location: "Consultorio 4",
    });
    const real = ev(e, "ev011")!;
    expect([real.summary, real.notes, real.location, real.pending]).toEqual(["Dentista (control)", undefined, "Consultorio 4", false]);
    await e.app.escrituras.actualizarEvento(real, { title: "Dentista", start: real.start, end: real.end, calendarId: CAL.personal });
    expect(Object.keys(cuerpo(escrituras(e)[1])).sort()).toEqual(["end", "start", "summary"]);
  });

  it("cambiar de calendario: primero move?destination= sin cuerpo, luego PATCH sobre el calendario nuevo", async () => {
    const e = await entorno();
    const orig = ev(e, "ev011")!;
    await e.app.escrituras.actualizarEvento(orig, { title: "Dentista", start: orig.start, end: orig.end, calendarId: CAL.gimnasio });
    const [m, p] = escrituras(e);
    expect([m.metodo, m.ruta, m.query, m.contentType, m.cuerpo]).toEqual([
      "POST", "/calendar/v3/calendars/personal%40ejemplo.test/events/ev011/move", "destination=gimnasio%2Dficticio%40group%2Ecalendar%2Egoogle%2Ecom", null, "",
    ]);
    expect([p.metodo, p.ruta]).toEqual(["PATCH", "/calendar/v3/calendars/gimnasio-ficticio%40group.calendar.google.com/events/ev011"]);
    expect([lista(e, CAL.personal).includes("ev011"), lista(e, CAL.gimnasio).includes("ev011"), ev(e, "ev011")!.calendarId]).toEqual([false, true, CAL.gimnasio]);
    expect([e.srv.evento(CAL.personal, "ev011")!.status, e.srv.evento(CAL.gimnasio, "ev011")!.summary]).toEqual(["cancelled", "Dentista"]);
  });

  it("si el PATCH falla tras un move bueno: la vista vuelve al original y Google queda en el calendario nuevo (C-10.15)", async () => {
    const e = await entorno();
    const orig = ev(e, "ev011")!;
    rechazar500(e, (p) => p.metodo === "PATCH");
    await e.app.escrituras.actualizarEvento(orig, { title: "Dentista", start: orig.start, end: orig.end, calendarId: CAL.gimnasio });
    expect(e.app.tienda.banner).toBe('Google rechazó el cambio en "Dentista": HTTP 500: {"error":{"code":500,"message":"Backend Error"}}');
    expect([lista(e, CAL.personal).includes("ev011"), lista(e, CAL.gimnasio).includes("ev011"), ev(e, "ev011")!.pending]).toEqual([true, false, false]);
    expect(e.srv.evento(CAL.gimnasio, "ev011")!.status).toBe("confirmed");
  });

  it("instancia de serie: editarla toca solo esa instancia; pasarla a otro calendario lo rechaza Google y se revierte", async () => {
    const e = await entorno();
    await alDia(e);
    await e.app.escrituras.crearEvento({
      calendarId: CAL.personal, title: "Correr", start: kit.fecha(2026, 12, 10, 6), end: kit.fecha(2026, 12, 10, 7), isAllDay: false, recurrence: ["RRULE:FREQ=DAILY"],
    });
    await e.sync.syncAll();
    const serie = [...e.srv.series.keys()][0];
    const inst = ev(e, `${serie}_20261212T110000Z`)!;
    await e.app.escrituras.actualizarEvento(inst, { title: "Correr largo", start: inst.start, end: kit.fecha(2026, 12, 12, 8), calendarId: CAL.personal });
    expect(escrituras(e)[escrituras(e).length - 1].ruta).toBe(`/calendar/v3/calendars/personal%40ejemplo.test/events/${serie}_20261212T110000Z`);
    expect([e.srv.evento(CAL.personal, `${serie}_20261212T110000Z`)!.summary, e.srv.evento(CAL.personal, `${serie}_20261211T110000Z`)!.summary]).toEqual(["Correr largo", "Correr"]);
    const otra = ev(e, `${serie}_20261211T110000Z`)!;
    await e.app.escrituras.actualizarEvento(otra, { title: "Correr", start: otra.start, end: otra.end, calendarId: CAL.gimnasio });
    expect(e.app.tienda.banner).toMatch(/^Google rechazó el cambio en "Correr": HTTP 400: \{"error":\{"errors":\[\{"domain":"calendar","reason":"cannotChangeOrganizerOfInstance"/);
    expect([ev(e, otra.id)!.calendarId, lista(e, CAL.gimnasio).includes(otra.id)]).toEqual([CAL.personal, false]);
  });

  it("otra cuenta usa el cliente de la cuenta original (C-10.16): Google no encuentra el destino", async () => {
    const e = await entorno();
    const orig = ev(e, "ev011")!;
    await e.app.escrituras.actualizarEvento(orig, { title: "Dentista", start: orig.start, end: orig.end, calendarId: CAL.trabajo });
    const [m] = escrituras(e);
    expect([m.ruta.endsWith("/ev011/move"), m.cuenta]).toEqual([true, "personal"]);
    expect(e.app.tienda.banner).toMatch(/^Google rechazó el cambio en "Dentista": HTTP 404: /);
    expect(ev(e, "ev011")!.calendarId).toBe(CAL.personal);
  });

  it("un evento pendiente no se edita (C-10.12)", async () => {
    const e = await entorno();
    const p = ev(e, "tmp-ejemplo-pendiente")!;
    await e.app.escrituras.actualizarEvento(p, { title: "Y", start: p.start, end: p.end, calendarId: p.calendarId });
    await e.app.escrituras.borrarEvento(p);
    expect(escrituras(e).length).toBe(0);
  });
});

describe("borrar (C-10.17, C-10.18, C-6.13)", () => {
  it("DELETE sin cuerpo; banner \"<título>\" eliminado; Google lo deja cancelado", async () => {
    const e = await entorno();
    const op = e.app.escrituras.borrarEvento(ev(e, "ev009")!);
    expect(ev(e, "ev009")).toBeNull();
    await op;
    const [p] = escrituras(e);
    expect([p.metodo, p.ruta, p.contentType, p.cuerpo]).toEqual(["DELETE", "/calendar/v3/calendars/personal%40ejemplo.test/events/ev009", null, ""]);
    expect(e.app.tienda.banner).toBe('"Llamada con el banco" eliminado');
    expect(e.srv.evento(CAL.personal, "ev009")!.status).toBe("cancelled");
  });

  it("rechazo: lo restaura con el banner de C-10.17", async () => {
    const e = await entorno();
    rechazar500(e);
    await e.app.escrituras.borrarEvento(ev(e, "ev009")!);
    expect(ev(e, "ev009")!.pending).toBe(false);
    expect(e.app.tienda.banner).toBe('Google rechazó eliminar "Llamada con el banco": HTTP 500: {"error":{"code":500,"message":"Backend Error"}}');
  });

  it("ya borrado en Google: 410 se restaura y el banner dice que el evento ya no existe (C-10.18, M8b1-2)", async () => {
    const e = await entorno();
    e.srv.borrar(CAL.personal, "ev009");
    await e.app.escrituras.borrarEvento(ev(e, "ev009")!);
    expect(e.app.tienda.banner).toBe('Google rechazó eliminar "Llamada con el banco": el evento ya no existe en Google');
    expect(ev(e, "ev009")).not.toBeNull();
    await alDia(e);
    expect(ev(e, "ev009")).toBeNull();
  });

  it("recurrente: borra solo la instancia", async () => {
    const e = await entorno();
    await e.app.escrituras.borrarEvento(ev(e, "ev002")!);
    expect([e.srv.evento(CAL.trabajo, "ev002")!.status, e.srv.evento(CAL.trabajo, "ev001")!.status]).toEqual(["cancelled", "confirmed"]);
  });
});

describe("el siguiente sync refleja lo escrito y lo persiste (C-3.15, C-8.20)", () => {
  it("crear, mover, editar y borrar quedan iguales en la tienda, en Google y en la caché guardada", async () => {
    const e = await entorno();
    await alDia(e);
    const w = e.app.escrituras;
    await w.crearEvento({ calendarId: CAL.personal, title: "Nuevo", start: kit.fecha(2026, 12, 11, 9), end: kit.fecha(2026, 12, 11, 10), isAllDay: false });
    await w.moverEvento(ev(e, "ev008")!, kit.fecha(2026, 12, 10, 15, 30), kit.fecha(2026, 12, 10, 16, 30));
    const d = ev(e, "ev010")!;
    await w.actualizarEvento(d, { title: "Taller de diseño v2", start: d.start, end: d.end, calendarId: CAL.trabajo });
    await w.borrarEvento(ev(e, "ev009")!);
    const guardadasAntes = e.almacen.guardadas.length;
    await e.sync.syncAll();
    const t = e.app.tienda;
    const nuevo = t.events(kit.fecha(2026, 12, 11)).find((x) => x.summary === "Nuevo")!;
    expect([nuevo.id.startsWith("tmp-"), nuevo.pending]).toEqual([false, false]);
    expect([iso(ev(e, "ev008")!.start), ev(e, "ev010")!.summary, ev(e, "ev009")]).toEqual(["2026-12-10T20:30:00Z", "Taller de diseño v2", null]);
    expect(e.almacen.guardadas.length).toBe(guardadasAntes + 1);
    const disco = e.almacen.guardadas[e.almacen.guardadas.length - 1];
    const enDisco = Object.values(disco.events).flat().map((x) => x.id);
    expect([enDisco.includes(nuevo.id), enDisco.includes("ev009"), enDisco.includes("ev008")]).toEqual([true, false, true]);
    expect(t.health.estado).toBe("ok");
  });
});
