import { aInstante, diasDelMes, partes } from "./zona";


export interface DateKit {
  readonly zona: string;
  startOfDay(d: Date): Date;
  startOfWeek(d: Date): Date;
  weekDays(anchor: Date): Date[];
  startOfMonth(d: Date): Date;
  monthGrid(anchor: Date): Date[];
  isSameDay(a: Date, b: Date): boolean;
  minutesIntoDay(d: Date): number;
  addDays(d: Date, n: number): Date;
  addWeeks(d: Date, n: number): Date;
  addMonths(d: Date, n: number): Date;
  fecha(y: number, mo: number, d: number, h?: number, mi?: number, s?: number): Date;
  componentes(d: Date): { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number };
  hourLabel(d: Date): string;
  dayNum(d: Date): string;
  weekdayShort(d: Date): string;
  monthYear(d: Date): string;
  monthName(d: Date): string;
  dayMonth(d: Date): string;
  timeShort(d: Date): string;
  fullDay(d: Date): string;
  agendaDay(d: Date): string;
}

const dos = (n: number) => String(n).padStart(2, "0");

export function cap(s: string): string {
  const [primero] = s;
  return primero === undefined ? s : primero.toLocaleUpperCase("es-MX") + s.slice(primero.length);
}

export function snap15(minutos: number): number {
  const x = minutos / 15;
  return Math.sign(x) * Math.round(Math.abs(x)) * 15;
}

export function crearDateKit(zona: string): DateKit {
  const ms = (d: Date) => d.getTime();
  const resto = (d: Date) => ((ms(d) % 1000) + 1000) % 1000;
  const aF = (y: number, mo: number, d: number, h: number, mi: number, s: number, extraMs = 0) =>
    new Date(aInstante(y, mo, d, h, mi, s, zona) + extraMs);

  const startOfDay = (d: Date): Date => {
    const p = partes(ms(d), zona);
    return aF(p.y, p.mo, p.d, 0, 0, 0);
  };
  const startOfWeek = (d: Date): Date => {
    const p = partes(ms(d), zona);
    return aF(p.y, p.mo, p.d - ((p.dow + 6) % 7), 0, 0, 0);
  };
  const addDays = (d: Date, n: number): Date => {
    const p = partes(ms(d), zona);
    return aF(p.y, p.mo, p.d + n, p.h, p.mi, p.s, resto(d));
  };
  const startOfMonth = (d: Date): Date => {
    const p = partes(ms(d), zona);
    return aF(p.y, p.mo, 1, 0, 0, 0);
  };
  const etiqueta = (d: Date, opc: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-MX", { timeZone: zona, ...opc }).format(d);

  return {
    zona,
    startOfDay,
    startOfWeek,
    weekDays(anchor) {
      const inicio = startOfWeek(anchor);
      return Array.from({ length: 7 }, (_, i) => addDays(inicio, i));
    },
    startOfMonth,
    monthGrid(anchor) {
      const inicio = startOfWeek(startOfMonth(anchor));
      return Array.from({ length: 42 }, (_, i) => addDays(inicio, i));
    },
    isSameDay(a, b) {
      const pa = partes(ms(a), zona), pb = partes(ms(b), zona);
      return pa.y === pb.y && pa.mo === pb.mo && pa.d === pb.d;
    },
    minutesIntoDay(d) {
      const p = partes(ms(d), zona);
      return p.h * 60 + p.mi + p.s / 60;
    },
    addDays,
    addWeeks: (d, n) => addDays(d, n * 7),
    addMonths(d, n) {
      const p = partes(ms(d), zona);
      const total = p.y * 12 + (p.mo - 1) + n;
      const y = Math.floor(total / 12), mo = total - y * 12 + 1;
      return aF(y, mo, Math.min(p.d, diasDelMes(y, mo)), p.h, p.mi, p.s, resto(d));
    },
    fecha: (y, mo, d, h = 0, mi = 0, s = 0) => aF(y, mo, d, h, mi, s),
    componentes(d) {
      const p = partes(ms(d), zona);
      return { year: p.y, month: p.mo, day: p.d, hour: p.h, minute: p.mi, second: p.s, weekday: p.dow + 1 };
    },
    hourLabel: (d) => dos(partes(ms(d), zona).h),
    dayNum: (d) => String(partes(ms(d), zona).d),
    weekdayShort: (d) => etiqueta(d, { weekday: "short" }),
    monthYear: (d) => `${etiqueta(d, { month: "long" })} ${partes(ms(d), zona).y}`,
    monthName: (d) => etiqueta(d, { month: "long" }),
    dayMonth: (d) => `${partes(ms(d), zona).d} ${etiqueta(d, { month: "short" })}`,
    timeShort: (d) => { const p = partes(ms(d), zona); return `${dos(p.h)}:${dos(p.mi)}`; },
    fullDay: (d) => `${etiqueta(d, { weekday: "long" })} ${partes(ms(d), zona).d} de ${etiqueta(d, { month: "long" })}`,
    agendaDay: (d) => `${etiqueta(d, { weekday: "long" })} · ${partes(ms(d), zona).d} ${etiqueta(d, { month: "short" })}`,
  };
}

export function zonaDelSistema(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
