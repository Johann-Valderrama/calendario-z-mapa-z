import { describe, expect, it } from "vitest";
import { crearDateKit } from "../fechas";
import { canon, formatoIngenuo, parseDue } from "./fechas-todoist";

const kit = crearDateKit("America/Bogota");

describe("TodoistDue.parse (D-2.5)", () => {
  it("testDateOnly: '2026-08-15' parsea, sin hora, día 15", () => {
    const r = parseDue("2026-08-15", kit);
    expect(r).not.toBeNull();
    expect(r!.hasTime).toBe(false);
    expect(kit.componentes(r!.fecha).day).toBe(15);
    expect(r!.fecha.getTime()).toBe(kit.fecha(2026, 8, 15).getTime());
  });

  it("testNaiveLocalDatetime: '2026-08-15T14:00:00' parsea, con hora, hora 14 en el calendario local", () => {
    const r = parseDue("2026-08-15T14:00:00", kit);
    expect(r).not.toBeNull();
    expect(r!.hasTime).toBe(true);
    expect(kit.componentes(r!.fecha).hour).toBe(14);
    expect(r!.fecha.toISOString()).toBe("2026-08-15T19:00:00.000Z");
  });

  it("testRFC3339WithOffset: '2026-08-15T20:00:00Z' parsea y tiene hora", () => {
    const r = parseDue("2026-08-15T20:00:00Z", kit);
    expect(r).not.toBeNull();
    expect(r!.hasTime).toBe(true);
    expect(r!.fecha.toISOString()).toBe("2026-08-15T20:00:00.000Z");
    expect(parseDue("2026-08-15T10:00:00-05:00", kit)!.fecha.toISOString()).toBe("2026-08-15T15:00:00.000Z");
  });

  it("testGarbageIsNil: 'mañana' no parsea", () => {
    expect(parseDue("mañana", kit)).toBeNull();
  });

  it("D-2.6: una hora ingenua con fracción de segundo no parsea (la tarea queda sin fecha)", () => {
    expect(parseDue("2026-12-11T08:00:00.000", kit)).toBeNull();
  });

  it("fechas imposibles u horas fuera de rango no parsean", () => {
    for (const raw of ["2026-02-30", "2026-02-30T10:00:00", "2026-08-15T24:00:00", "2026-08-15T10:60:00", "2026-13-01", "", "2026-08-15 14:00:00"]) {
      expect(parseDue(raw, kit), raw).toBeNull();
    }
  });

  it("una hora que no existe en la zona (salto de horario de verano) no parsea; la que sí existe, sí", () => {
    const ny = crearDateKit("America/New_York");
    expect(parseDue("2026-03-08T02:30:00", ny)).toBeNull();
    expect(parseDue("2026-03-08T03:30:00", ny)!.hasTime).toBe(true);
  });
});

describe("formatoIngenuo (D-1.10)", () => {
  it("hora local sin desfase, con ceros a la izquierda", () => {
    expect(formatoIngenuo(kit.fecha(2026, 8, 5, 9, 7, 3), kit)).toBe("2026-08-05T09:07:03");
    expect(formatoIngenuo(new Date("2026-12-09T15:30:00Z"), kit)).toBe("2026-12-09T10:30:00");
  });
  it("es la inversa de parseDue", () => {
    const d = kit.fecha(2026, 12, 9, 14, 45);
    expect(parseDue(formatoIngenuo(d, kit), kit)!.fecha.getTime()).toBe(d.getTime());
  });
});

describe("TodoSection.canon (D-2.7)", () => {
  it("testEmojiAndCaseCollapse", () => {
    expect(canon("💡 Ideas")).toBe("ideas");
    expect(canon("IDEAS")).toBe("ideas");
  });
  it("testAccentsAndSpaces", () => {
    expect(canon("  Por Hacer ")).toBe("por hacer");
    expect(canon("HACIÉNDO")).toBe("haciendo");
  });
  it("testDistinctNamesStayDistinct", () => {
    expect(canon("Esperando")).not.toBe(canon("Haciendo"));
  });
  it("los espacios internos no se colapsan, los números se conservan y los símbolos desaparecen", () => {
    expect(canon("a  b")).toBe("a  b");
    expect(canon("🔥 Haciendo")).toBe("haciendo");
    expect(canon("Fase 2 (revisión)")).toBe("fase 2 revision");
    expect(canon("📋 Por hacer")).toBe(canon("por hacer"));
  });
});
