import { describe, expect, test } from "vitest";
import { crearDateKit } from "./index";

const kit = crearDateKit("America/Bogota");

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

describe("C-2.13: los nueve formatos de GDate.swift:74-89 con locale es_MX", () => {
  test("hourLabel 'HH': dos dígitos de 00 a 23", () => {
    for (let h = 0; h < 24; h++) expect(kit.hourLabel(kit.fecha(2026, 11, 29, h, 30))).toBe(String(h).padStart(2, "0"));
  });

  test("dayNum 'd': sin cero a la izquierda, de 1 a 31", () => {
    for (let d = 1; d <= 31; d++) expect(kit.dayNum(kit.fecha(2026, 12, d, 10))).toBe(String(d));
  });

  test("weekdayShort 'EEE': los siete días sin punto", () => {
    DIAS_CORTOS.forEach((corto, i) => expect(kit.weekdayShort(kit.addDays(kit.fecha(2026, 11, 29, 12), i))).toBe(corto));
  });

  test("monthYear 'MMMM yyyy': los doce meses con el año de cuatro dígitos", () => {
    MESES.forEach((mes, i) => expect(kit.monthYear(kit.fecha(2026, i + 1, 15, 12))).toBe(`${mes} 2026`));
  });

  test("monthName 'MMMM': los doce meses en minúscula", () => {
    MESES.forEach((mes, i) => expect(kit.monthName(kit.fecha(2026, i + 1, 15, 12))).toBe(mes));
  });

  test("dayMonth 'd MMM': día sin cero y mes corto sin punto (septiembre = sep)", () => {
    MESES_CORTOS.forEach((mes, i) => expect(kit.dayMonth(kit.fecha(2026, i + 1, 5, 12))).toBe(`5 ${mes}`));
    expect(kit.dayMonth(kit.fecha(2026, 11, 29, 12))).toBe("29 nov");
  });

  test("timeShort 'HH:mm': 24 horas con ceros", () => {
    expect(kit.timeShort(kit.fecha(2026, 11, 29, 0, 0))).toBe("00:00");
    expect(kit.timeShort(kit.fecha(2026, 11, 29, 9, 5))).toBe("09:05");
    expect(kit.timeShort(kit.fecha(2026, 11, 29, 13, 45))).toBe("13:45");
    expect(kit.timeShort(kit.fecha(2026, 11, 29, 23, 59))).toBe("23:59");
  });

  test("fullDay \"EEEE d 'de' MMMM\": día de la semana completo, día y mes completo", () => {
    const semana = ["domingo 29 de noviembre", "lunes 30 de noviembre", "martes 1 de diciembre", "miércoles 2 de diciembre", "jueves 3 de diciembre", "viernes 4 de diciembre", "sábado 5 de diciembre"];
    semana.forEach((esperado, i) => expect(kit.fullDay(kit.addDays(kit.fecha(2026, 11, 29, 12), i))).toBe(esperado));
    expect(kit.fullDay(kit.fecha(2026, 1, 1, 12))).toBe("jueves 1 de enero");
  });

  test("agendaDay 'EEEE · d MMM': día completo, punto medio, día y mes corto", () => {
    expect(kit.agendaDay(kit.fecha(2026, 11, 29, 12))).toBe("domingo · 29 nov");
    expect(kit.agendaDay(kit.fecha(2026, 9, 3, 12))).toBe("jueves · 3 sep");
    expect(kit.agendaDay(kit.fecha(2026, 3, 18, 12))).toBe("miércoles · 18 mar");
    expect(kit.agendaDay(kit.fecha(2026, 12, 12, 12))).toBe("sábado · 12 dic");
  });
});
