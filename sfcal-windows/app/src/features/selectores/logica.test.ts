import { describe, expect, it } from "vitest";
import { fechasEjemplo } from "../app/pruebas";
import { aTextoFecha, aTextoHora, conSegmentoFecha, conSegmentoHora, diasDelMes, disposicionFecha, pasoFecha, pasoHora, teclearDigito, textoSegmentoFecha, textoSegmentoHora } from "./logica";

const kit = fechasEjemplo();

describe("texto de los selectores (A-1.16, A-1.17)", () => {
  const d = kit.fecha(2026, 12, 9, 9, 5);
  it("el valor es YYYY-MM-DD y HH:mm de 24 h en la zona de la app", () => {
    expect(aTextoFecha(kit, d)).toBe("2026-12-09");
    expect(aTextoHora(kit, d)).toBe("09:05");
  });
  it("la fecha se muestra con día sin cero y mes de dos dígitos; la hora con dos dígitos (original, 9/12/2026 y 1/01/2027)", () => {
    expect(["dia", "mes", "anio"].map((s) => textoSegmentoFecha(kit, d, s as "dia"))).toEqual(["9", "12", "2026"]);
    expect(["dia", "mes", "anio"].map((s) => textoSegmentoFecha(kit, kit.fecha(2027, 1, 1), s as "dia"))).toEqual(["1", "01", "2027"]);
    expect(["hora", "minuto"].map((s) => textoSegmentoHora(kit, d, s as "hora"))).toEqual(["09", "05"]);
  });
});

describe("orden de los segmentos desde Intl.DateTimeFormat().formatToParts (M8e-4)", () => {
  it("es_MX sigue d/M/aaaa", () => {
    expect(disposicionFecha("es-MX")).toEqual({ segmentos: ["dia", "mes", "anio"], separadores: ["/", "/"] });
  });
  it("en-US da M/d/aaaa", () => {
    expect(disposicionFecha("en-US")).toEqual({ segmentos: ["mes", "dia", "anio"], separadores: ["/", "/"] });
  });
});

describe("segmentos", () => {
  it("cambiar el mes a uno más corto baja el día al último del mes", () => {
    const n = conSegmentoFecha(kit, kit.fecha(2026, 3, 31, 10, 30, 20), "mes", 4);
    expect(kit.componentes(n)).toMatchObject({ year: 2026, month: 4, day: 30, hour: 10, minute: 30, second: 20 });
  });
  it("cambiar la hora conserva el día y los segundos", () => {
    const n = conSegmentoHora(kit, kit.fecha(2026, 12, 9, 14, 30, 20), "hora", 7);
    expect(kit.componentes(n)).toMatchObject({ day: 9, hour: 7, minute: 30, second: 20 });
  });
  it("febrero tiene 29 días solo en bisiesto", () => {
    expect([diasDelMes(2028, 2), diasDelMes(2026, 2), diasDelMes(2026, 12)]).toEqual([29, 28, 31]);
  });
});

describe("↑/↓ y escalonador acarrean al vecino como el original (M8e-3, medido en orig.app: 9/12/2026 10:30)", () => {
  it("día ↑ desde 9 va a 10", () => {
    expect(kit.componentes(pasoFecha(kit, kit.fecha(2026, 12, 9), "dia", 1))).toMatchObject({ year: 2026, month: 12, day: 10 });
  });
  it("día ↓ diez veces desde 10/12 llega al 30/11 (el día 0 de diciembre es el último de noviembre)", () => {
    expect(kit.componentes(pasoFecha(kit, kit.fecha(2026, 12, 10), "dia", -10))).toMatchObject({ year: 2026, month: 11, day: 30 });
  });
  it("día ↑ desde 30/11 pasa al 1/12", () => {
    expect(kit.componentes(pasoFecha(kit, kit.fecha(2026, 11, 30), "dia", 1))).toMatchObject({ year: 2026, month: 12, day: 1 });
  });
  it("mes ↑ desde diciembre va a enero del año siguiente", () => {
    expect(kit.componentes(pasoFecha(kit, kit.fecha(2026, 12, 1), "mes", 1))).toMatchObject({ year: 2027, month: 1, day: 1 });
  });
  it("mes ↓ desde enero 2027 vuelve a diciembre 2026 y otra vez a noviembre", () => {
    const dic = pasoFecha(kit, kit.fecha(2027, 1, 1), "mes", -1);
    expect(kit.componentes(dic)).toMatchObject({ year: 2026, month: 12 });
    expect(kit.componentes(pasoFecha(kit, dic, "mes", -1))).toMatchObject({ year: 2026, month: 11 });
  });
  it("año ↑ y ↓ ±1 (2026 a 2027 a 2025)", () => {
    const arriba = pasoFecha(kit, kit.fecha(2026, 12, 1), "anio", 1);
    expect(kit.componentes(arriba).year).toBe(2027);
    expect(kit.componentes(pasoFecha(kit, arriba, "anio", -2)).year).toBe(2025);
  });
  it("hora ↑ catorce veces desde 10:30 llega a las 00:30 del día siguiente", () => {
    expect(kit.componentes(pasoHora(kit, kit.fecha(2026, 12, 9, 10, 30), "hora", 14))).toMatchObject({ day: 10, hour: 0, minute: 30 });
  });
  it("hora ↓ desde 00:30 del 10/12 vuelve a las 23:30 del 9/12", () => {
    expect(kit.componentes(pasoHora(kit, kit.fecha(2026, 12, 10, 0, 30), "hora", -1))).toMatchObject({ day: 9, hour: 23, minute: 30 });
  });
  it("minuto ↑ de 30 a 31 y ↓ treinta y dos veces baja a las 22:59 de la hora anterior", () => {
    const m31 = pasoHora(kit, kit.fecha(2026, 12, 9, 23, 30), "minuto", 1);
    expect(kit.componentes(m31)).toMatchObject({ hour: 23, minute: 31 });
    expect(kit.componentes(pasoHora(kit, m31, "minuto", -32))).toMatchObject({ hour: 22, minute: 59 });
  });
});

describe("teclear dígitos (M8e-3, medido en orig.app con KitBanco; sin salto al segmento siguiente)", () => {
  it("un día de un dígito vale de inmediato (7) y un dígito más que lo vuelva inválido (78) se ignora", () => {
    expect(teclearDigito("dia", "", "7")).toEqual({ texto: "7", valor: 7 });
    expect(teclearDigito("dia", "7", "8")).toEqual({ texto: "7", valor: null });
  });
  it("cero seguido de un dígito vale ese dígito (09 y 07); 00 y 0 solo no cambian nada", () => {
    expect(teclearDigito("dia", "0", "9")).toEqual({ texto: "09", valor: 9 });
    expect(teclearDigito("mes", "0", "7")).toEqual({ texto: "07", valor: 7 });
    expect(teclearDigito("dia", "", "0").valor).toBeNull();
    expect(teclearDigito("dia", "0", "0").valor).toBeNull();
    expect(teclearDigito("mes", "0", "0").valor).toBeNull();
  });
  it("un mes de dos dígitos fuera de rango se ignora (77)", () => {
    expect(teclearDigito("mes", "7", "7")).toEqual({ texto: "7", valor: null });
  });
  it("el día 31 es válido y 35 se ignora", () => {
    expect(teclearDigito("dia", "3", "1")).toEqual({ texto: "31", valor: 31 });
    expect(teclearDigito("dia", "3", "5")).toEqual({ texto: "3", valor: null });
  });
  it("con el segmento lleno otro dígito no cambia nada", () => {
    expect(teclearDigito("dia", "09", "5")).toEqual({ texto: "09", valor: null });
  });
  it("hora y minuto: dos dígitos, 0 vale 0 y 24 o 60 se ignoran", () => {
    expect(teclearDigito("hora", "", "0")).toEqual({ texto: "0", valor: 0 });
    expect(teclearDigito("hora", "1", "4")).toEqual({ texto: "14", valor: 14 });
    expect(teclearDigito("hora", "2", "4")).toEqual({ texto: "2", valor: null });
    expect(teclearDigito("minuto", "6", "0").valor).toBeNull();
    expect(teclearDigito("minuto", "0", "7")).toEqual({ texto: "07", valor: 7 });
  });
  it("el año admite hasta cuatro dígitos (9999) y un quinto se ignora; vale solo con los cuatro", () => {
    expect(teclearDigito("anio", "20", "2").valor).toBeNull();
    expect(teclearDigito("anio", "999", "9")).toEqual({ texto: "9999", valor: 9999 });
    expect(teclearDigito("anio", "7777", "8")).toEqual({ texto: "7777", valor: null });
  });
});
