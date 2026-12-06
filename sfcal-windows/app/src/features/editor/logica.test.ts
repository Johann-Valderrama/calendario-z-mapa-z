import { describe, expect, it } from "vitest";
import { fechasEjemplo } from "../app/pruebas";
import type { CalendarInfo, CalEvent } from "../modelo";
import {
  acotarFin, armarCreacion, armarEdicion, colocarPopover, listaInvitados,
  opcionesDeCalendario, RECURRENCIAS, recortar, resumenDelPie, type DatosFormulario,
} from "./logica";

const kit = fechasEjemplo();
const min = (n: number) => n * 60_000;

const datos = (p: Partial<DatosFormulario> = {}): DatosFormulario => ({
  title: "Reunión", descripcion: "", lugar: "", invitados: "", recurrencia: "nunca", allDay: false,
  start: kit.fecha(2026, 12, 10, 10), end: kit.fecha(2026, 12, 10, 11), calendarId: "cal", ...p,
});

const evento = (p: Partial<CalEvent> = {}): CalEvent => ({
  id: "e1", calendarId: "cal", accountId: "cuenta", summary: "Original", start: kit.fecha(2026, 12, 10, 10),
  end: kit.fecha(2026, 12, 10, 11), isAllDay: false, status: "confirmed", pending: false, ...p,
});

describe("B-4.10 repetición", () => {
  it("5 opciones, en este orden, con estas etiquetas y reglas", () => {
    expect(RECURRENCIAS.map((r) => [r.id, r.etiqueta, r.regla])).toEqual([
      ["nunca", "No se repite", null],
      ["diario", "Todos los días", "RRULE:FREQ=DAILY"],
      ["semanal", "Semanal (este día)", "RRULE:FREQ=WEEKLY"],
      ["lunAVie", "Lun a vie", "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
      ["mensual", "Mensual (mismo día)", "RRULE:FREQ=MONTHLY"],
    ]);
  });
});

describe("B-4.11 invitados", () => {
  it("separa por coma, recorta espacios y descarta lo que no tiene @", () => {
    expect(listaInvitados("a@x.com, bad , b@y.com ,  c@z,,")).toEqual(["a@x.com", "b@y.com", "c@z"]);
    expect(listaInvitados("")).toEqual([]);
    expect(listaInvitados("sin arroba")).toEqual([]);
  });
});

describe("B-4.13 resumen del pie", () => {
  it("calendario, repetición en minúsculas, invitados en singular o plural, y el destino", () => {
    expect(resumenDelPie("Personal", "nunca", "")).toBe("Personal · → Google/Apple");
    expect(resumenDelPie("Personal", "lunAVie", "a@x.com")).toBe("Personal · lun a vie · 1 invitado · → Google/Apple");
    expect(resumenDelPie(null, "mensual", "a@x.com, b@y.com")).toBe("… · mensual (mismo día) · 2 invitados · → Google/Apple");
  });
});

describe("B-4.8 calendarios que se ofrecen", () => {
  const cal = (id: string, accountId: string, accessRole: string, summary = id): CalendarInfo => ({
    id, accountId, summary, bgColorHex: "#000000", fgColorHex: "#ffffff", accessRole, isPrimary: false,
  });
  const todos = [
    cal("a", "p", "owner"), cal("b", "p", "writer"), cal("c", "p", "reader"), cal("d", "p", "freeBusyReader"),
    cal("e", "t", "owner"), cal("o", "p", "owner", "Objetivo de la semana"), cal("f", "t", "reader"),
  ];
  it("al crear: solo los escribibles y que no son Objetivo", () => {
    expect(opcionesDeCalendario(todos, null).map((c) => c.id)).toEqual(["a", "b", "e"]);
  });
  it("al editar: además, solo los de la misma cuenta del evento", () => {
    expect(opcionesDeCalendario(todos, evento({ accountId: "p" })).map((c) => c.id)).toEqual(["a", "b"]);
    expect(opcionesDeCalendario(todos, evento({ accountId: "t" })).map((c) => c.id)).toEqual(["e"]);
  });
});

describe("B-1.10, B-1.11 crear", () => {
  it("título vacío o solo espacios = «Nuevo evento»; recorta", () => {
    expect(armarCreacion(datos({ title: "   " })).title).toBe("Nuevo evento");
    expect(armarCreacion(datos({ title: "  Hola \t" })).title).toBe("Hola");
  });
  it("con hora: fin = max(fin, inicio + 15 min)", () => {
    const s = kit.fecha(2026, 12, 10, 10);
    expect(armarCreacion(datos({ start: s, end: new Date(s.getTime() + min(5)) })).end).toEqual(new Date(s.getTime() + min(15)));
    expect(armarCreacion(datos({ start: s, end: new Date(s.getTime() - min(60)) })).end).toEqual(new Date(s.getTime() + min(15)));
    expect(armarCreacion(datos({ start: s, end: new Date(s.getTime() + min(90)) })).end).toEqual(new Date(s.getTime() + min(90)));
  });
  it("todo el día: fin = inicio", () => {
    const s = kit.fecha(2026, 12, 10, 10, 30);
    const r = armarCreacion(datos({ allDay: true, start: s, end: new Date(s.getTime() + min(500)) }));
    expect(r.isAllDay).toBe(true);
    expect(r.end).toEqual(s);
  });
  it("repetición como lista de reglas e invitados filtrados; descripción y lugar tal cual (vacío = ausente lo decide la tienda)", () => {
    const r = armarCreacion(datos({ recurrencia: "diario", invitados: "a@x.com, no", descripcion: "d", lugar: "" }));
    expect(r.recurrence).toEqual(["RRULE:FREQ=DAILY"]);
    expect(r.attendees).toEqual(["a@x.com"]);
    expect(r.description).toBe("d");
    expect(r.location).toBe("");
    expect(armarCreacion(datos()).recurrence).toEqual([]);
  });
});

describe("B-5.1, B-5.2, B-5.6 guardar en edición", () => {
  it("título recortado; si queda vacío conserva el anterior", () => {
    expect(armarEdicion(evento(), datos({ title: "  Nuevo  " })).title).toBe("Nuevo");
    expect(armarEdicion(evento(), datos({ title: "   " })).title).toBe("Original");
  });
  it("con hora: fin = max(fin, inicio + 15 min)", () => {
    const s = kit.fecha(2026, 12, 10, 10);
    expect(armarEdicion(evento(), datos({ start: s, end: new Date(s.getTime() + min(5)) })).end).toEqual(new Date(s.getTime() + min(15)));
    expect(armarEdicion(evento(), datos({ start: s, end: new Date(s.getTime() + min(45)) })).end).toEqual(new Date(s.getTime() + min(45)));
  });
  it("evento de todo el día: el fin se deja tal cual, aunque quede antes del inicio", () => {
    const s = kit.fecha(2026, 12, 12);
    const fin = kit.fecha(2026, 12, 11);
    expect(armarEdicion(evento({ isAllDay: true }), datos({ allDay: true, start: s, end: fin })).end).toEqual(fin);
  });
  it("manda el calendario elegido, la descripción y el lugar (vacíos = borrar)", () => {
    const r = armarEdicion(evento(), datos({ calendarId: "otro", descripcion: "", lugar: "Sala 3" }));
    expect([r.calendarId, r.description, r.location]).toEqual(["otro", "", "Sala 3"]);
  });
});

describe("B-4.4 selector de «Termina»", () => {
  it("no admite valores anteriores a inicio + 5 min", () => {
    const s = kit.fecha(2026, 12, 10, 10);
    expect(acotarFin(s, new Date(s.getTime() + min(1)))).toEqual(new Date(s.getTime() + min(5)));
    expect(acotarFin(s, new Date(s.getTime() - min(60)))).toEqual(new Date(s.getTime() + min(5)));
    expect(acotarFin(s, new Date(s.getTime() + min(30)))).toEqual(new Date(s.getTime() + min(30)));
  });
});

describe("recortar", () => {
  it("recortar quita espacios y tabuladores, no saltos de línea", () => {
    expect(recortar(" \t hola \t")).toBe("hola");
    expect(recortar("\nhola")).toBe("\nhola");
  });
});

describe("B-3.1 posición del popover", () => {
  const a = { left: 400, top: 300, width: 100, height: 60 };
  it("a la derecha del bloque, con la flecha al centro del bloque", () => {
    const c = colocarPopover(a, 460, 300, 1600, 1120, "derecha");
    expect(c.lado).toBe("derecha");
    expect(c.x).toBe(509);
    expect(c.y).toBe(330 - 150);
    expect(c.flecha).toBe(150);
  });
  it("sin lugar a la derecha pasa a la izquierda", () => {
    const c = colocarPopover({ ...a, left: 1300 }, 460, 300, 1600, 1120, "derecha");
    expect(c.lado).toBe("izquierda");
    expect(c.x).toBe(1300 - 9 - 460);
  });
  it("debajo de la píldora, centrado; sin lugar abajo, encima; siempre dentro de la ventana", () => {
    const abajo = colocarPopover(a, 460, 300, 1600, 1120, "abajo");
    expect([abajo.lado, abajo.y, abajo.x]).toEqual(["abajo", 369, 450 - 230]);
    const arriba = colocarPopover({ ...a, top: 900 }, 460, 300, 1600, 1120, "abajo");
    expect([arriba.lado, arriba.y]).toEqual(["arriba", 900 - 9 - 300]);
    const borde = colocarPopover({ left: 0, top: 300, width: 20, height: 20 }, 460, 300, 1600, 1120, "abajo");
    expect(borde.x).toBe(8);
    expect(borde.flecha).toBe(14);
  });
});
