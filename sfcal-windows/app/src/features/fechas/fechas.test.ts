import { describe, expect, test } from "vitest";
import { crearDateKit, GDate, snap15 } from "./index";

const ZONA = "America/Bogota";
const kit = crearDateKit(ZONA);

describe("GDateTests", () => {
  test("testParseRFC3339WithOffset", () => {
    const d = GDate.parse("2026-08-15T09:30:00-06:00", ZONA);
    expect(d).not.toBeNull();
    const utc = GDate.parse("2026-08-15T15:30:00Z", ZONA);
    expect(d).toEqual(utc);
  });

  test("testParseAllDay", () => {
    const d = GDate.parse("2026-08-15", ZONA);
    expect(d).not.toBeNull();
    expect(kit.componentes(d!).hour).toBe(0);
  });

  test("testWeekStartsMonday", () => {
    const sat = kit.fecha(2026, 8, 15);
    const week = kit.weekDays(sat);
    expect(week.length).toBe(7);
    expect(kit.componentes(week[0]).weekday).toBe(2);
    expect(kit.componentes(week[0]).day).toBe(10);
  });

  test("testSnap15", () => {
    expect(snap15(0)).toBe(0);
    expect(snap15(7)).toBe(0);
    expect(snap15(8)).toBe(15);
    expect(snap15(52)).toBe(45);
    expect(snap15(53)).toBe(60);
  });
});

describe("zonas distintas a la del equipo (C-2)", () => {
  test("format escribe UTC con Z, sin fracción", () => {
    expect(GDate.format(new Date(Date.UTC(2026, 7, 15, 15, 30, 0, 999)))).toBe("2026-08-15T15:30:00Z");
  });

  test("formatDay usa la zona dada", () => {
    const d = new Date(Date.UTC(2026, 7, 15, 3, 0, 0));
    expect(GDate.formatDay(d, "America/Bogota")).toBe("2026-08-14");
    expect(GDate.formatDay(d, "Europe/Madrid")).toBe("2026-08-15");
  });

  test("Santiago 2026-09-06: la medianoche no existe, parse da null y startOfDay da la 01:00", () => {
    const santiago = crearDateKit("America/Santiago");
    expect(GDate.parse("2026-09-06", "America/Santiago")).toBeNull();
    const inicio = santiago.startOfDay(new Date(Date.UTC(2026, 8, 6, 15, 0, 0)));
    expect(santiago.componentes(inicio)).toMatchObject({ day: 6, hour: 1, minute: 0 });
  });

  test("parse: sin desfase, con espacio o vacío no parsea; fecha imposible tampoco", () => {
    for (const s of ["2026-05-31T09:30:00", "2026-05-31 09:30:00Z", "", "mañana", "2026-02-30", "2026-13-01"]) {
      expect(GDate.parse(s, ZONA)).toBeNull();
    }
  });

  test("addMonths recorta al último día del mes; addDays suma días civiles en el cambio de horario", () => {
    const ny = crearDateKit("America/New_York");
    expect(ny.componentes(ny.addMonths(ny.fecha(2026, 1, 31, 10), 1))).toMatchObject({ month: 2, day: 28, hour: 10 });
    const t = ny.addDays(ny.fecha(2026, 3, 7, 12), 1);
    expect(ny.componentes(t)).toMatchObject({ day: 8, hour: 12 });
    expect(t.getTime() - ny.fecha(2026, 3, 7, 12).getTime()).toBe(23 * 3600_000);
  });
});
