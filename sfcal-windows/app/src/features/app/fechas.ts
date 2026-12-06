
export interface OperacionesFecha {
  startOfDay(d: Date): Date;
  startOfWeek(d: Date): Date;
  addDays(d: Date, n: number): Date;
  addWeeks(d: Date, n: number): Date;
  addMonths(d: Date, n: number): Date;
}

export function addYears(f: OperacionesFecha, d: Date, n: number): Date {
  return f.addMonths(d, 12 * n);
}
