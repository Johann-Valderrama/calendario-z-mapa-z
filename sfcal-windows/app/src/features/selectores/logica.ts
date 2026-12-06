import type { DateKit } from "../fechas";

export type SegmentoFecha = "dia" | "mes" | "anio";
export type SegmentoHora = "hora" | "minuto";

export const SEGMENTOS_FECHA: readonly SegmentoFecha[] = ["dia", "mes", "anio"];
export const SEGMENTOS_HORA: readonly SegmentoHora[] = ["hora", "minuto"];

const dos = (n: number) => String(n).padStart(2, "0");

export const diasDelMes = (anio: number, mes: number): number => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

export function aTextoFecha(fechas: DateKit, d: Date): string {
  const c = fechas.componentes(d);
  return `${String(c.year).padStart(4, "0")}-${dos(c.month)}-${dos(c.day)}`;
}

export function aTextoHora(fechas: DateKit, d: Date): string {
  const c = fechas.componentes(d);
  return `${dos(c.hour)}:${dos(c.minute)}`;
}

export function textoSegmentoFecha(fechas: DateKit, d: Date, s: SegmentoFecha): string {
  const c = fechas.componentes(d);
  return s === "dia" ? String(c.day) : s === "mes" ? dos(c.month) : String(c.year);
}

export function textoSegmentoHora(fechas: DateKit, d: Date, s: SegmentoHora): string {
  const c = fechas.componentes(d);
  return dos(s === "hora" ? c.hour : c.minute);
}

export function conSegmentoFecha(fechas: DateKit, d: Date, s: SegmentoFecha, valor: number): Date {
  const c = fechas.componentes(d);
  let { year, month, day } = c;
  if (s === "dia") day = valor;
  else if (s === "mes") month = valor;
  else year = valor;
  day = Math.min(day, diasDelMes(year, month));
  return fechas.fecha(year, month, day, c.hour, c.minute, c.second);
}

export function conSegmentoHora(fechas: DateKit, d: Date, s: SegmentoHora, valor: number): Date {
  const c = fechas.componentes(d);
  return fechas.fecha(c.year, c.month, c.day, s === "hora" ? valor : c.hour, s === "minuto" ? valor : c.minute, c.second);
}

export function pasoFecha(fechas: DateKit, d: Date, s: SegmentoFecha, delta: number): Date {
  if (s === "dia") return fechas.addDays(d, delta);
  return fechas.addMonths(d, s === "mes" ? delta : delta * 12);
}

export function pasoHora(fechas: DateKit, d: Date, s: SegmentoHora, delta: number): Date {
  return new Date(d.getTime() + delta * (s === "hora" ? 3_600_000 : 60_000));
}

export interface DisposicionFecha {
  segmentos: SegmentoFecha[];
  separadores: string[];
}

const SEGMENTO_DE_PARTE: Record<string, SegmentoFecha> = { day: "dia", month: "mes", year: "anio" };

export function disposicionFecha(locale?: string): DisposicionFecha {
  const partes = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(new Date(Date.UTC(2026, 11, 9)));
  const segmentos: SegmentoFecha[] = [];
  const separadores: string[] = [];
  for (const p of partes) {
    const seg = SEGMENTO_DE_PARTE[p.type];
    if (seg) segmentos.push(seg);
    else if (p.type === "literal" && segmentos.length > 0 && segmentos.length < 3) separadores.push(p.value);
  }
  return { segmentos, separadores };
}

export interface Digitos {
  texto: string;
  valor: number | null;
}

const LARGO: Record<SegmentoFecha | SegmentoHora, number> = { dia: 2, mes: 2, anio: 4, hora: 2, minuto: 2 };
const MAXIMO: Record<SegmentoFecha | SegmentoHora, number> = { dia: 31, mes: 12, anio: 9999, hora: 23, minuto: 59 };
const MINIMO: Record<SegmentoFecha | SegmentoHora, number> = { dia: 1, mes: 1, anio: 1000, hora: 0, minuto: 0 };

export function teclearDigito(s: SegmentoFecha | SegmentoHora, acumulado: string, digito: string): Digitos {
  if (acumulado.length >= LARGO[s]) return { texto: acumulado, valor: null };
  const texto = acumulado + digito;
  const n = Number(texto);
  if (n > MAXIMO[s]) return { texto: acumulado, valor: null };
  const valor = n >= MINIMO[s] && (s !== "anio" || texto.length === LARGO[s]) ? n : null;
  return { texto, valor };
}
