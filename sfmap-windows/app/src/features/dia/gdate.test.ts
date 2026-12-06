import { describe, expect, it } from "vitest";
import { cap, crearDateKit } from "./datekit";

const kit = crearDateKit("UTC");
const en = (s: number) => new Date(s * 1000);

describe("etiquetas en español de DateKit (Dia/GDate.swift, es_MX)", () => {
  it("las nueve etiquetas dan lo que dio el Swift en cinco instantes", () => {
    const casos: [number, string[]][] = [
      [1768392000, ["12", "14", "mié", "enero 2026", "enero", "14 ene", "12:00", "miércoles 14 de enero", "miércoles · 14 ene"]],
      [1773921300, ["11", "19", "jue", "marzo 2026", "marzo", "19 mar", "11:55", "jueves 19 de marzo", "jueves · 19 mar"]],
      [1783555200, ["00", "9", "jue", "julio 2026", "julio", "9 jul", "00:00", "jueves 9 de julio", "jueves · 9 jul"]],
      [1790000000, ["14", "21", "lun", "septiembre 2026", "septiembre", "21 sep", "14:13", "lunes 21 de septiembre", "lunes · 21 sep"]],
      [1798761600, ["00", "1", "vie", "enero 2027", "enero", "1 ene", "00:00", "viernes 1 de enero", "viernes · 1 ene"]],
    ];
    for (const [t, esperado] of casos) {
      const d = en(t);
      expect([kit.hourLabel(d), kit.dayNum(d), kit.weekdayShort(d), kit.monthYear(d), kit.monthName(d), kit.dayMonth(d),
        kit.timeShort(d), kit.fullDay(d), kit.agendaDay(d)]).toEqual(esperado);
    }
  });
  it("los doce meses, largo y corto, y los siete dias, largo y corto", () => {
    const meses = "enero/ene,febrero/feb,marzo/mar,abril/abr,mayo/may,junio/jun,julio/jul,agosto/ago,septiembre/sep,octubre/oct,noviembre/nov,diciembre/dic".split(",");
    expect(meses.map((_, i) => `${kit.monthName(kit.fecha(2026, i + 1, 15))}/${kit.dayMonth(kit.fecha(2026, i + 1, 15)).split(" ")[1]}`)).toEqual(meses);
    const dias = "lunes/lun,martes/mar,miércoles/mié,jueves/jue,viernes/vie,sábado/sáb,domingo/dom".split(",");
    expect(dias.map((_, i) => {
      const d = kit.fecha(2026, 6, i + 1);
      return `${kit.fullDay(d).split(" ")[0]}/${kit.weekdayShort(d)}`;
    })).toEqual(dias);
  });
  it("cap sube solo la primera letra y deja la cadena vacia", () => {
    expect(cap("miércoles 14 de enero")).toBe("Miércoles 14 de enero");
    expect(cap("ñandú")).toBe("Ñandú");
    expect(cap("")).toBe("");
    expect(cap("ya Mayor")).toBe("Ya Mayor");
  });
});
