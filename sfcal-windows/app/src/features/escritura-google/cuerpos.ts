import { GDate, type DateKit } from "../fechas";

export type CuerpoFechas = { start: Record<string, string>; end: Record<string, string> };

export function cuerpoFechas(fechas: Pick<DateKit, "zona" | "addDays">, start: Date, end: Date, isAllDay: boolean): CuerpoFechas {
  if (isAllDay) {
    const minimo = fechas.addDays(start, 1);
    const fin = end.getTime() >= minimo.getTime() ? end : minimo;
    return { start: { date: GDate.formatDay(start, fechas.zona) }, end: { date: GDate.formatDay(fin, fechas.zona) } };
  }
  const tz = fechas.zona;
  return { start: { dateTime: GDate.format(start), timeZone: tz }, end: { dateTime: GDate.format(end), timeZone: tz } };
}

export function cuerpoInsertar(
  fechas: Pick<DateKit, "zona" | "addDays">,
  p: { summary: string; start: Date; end: Date; isAllDay: boolean; description?: string; location?: string; recurrence?: string[]; attendees?: string[]; id?: string },
): Record<string, unknown> {
  const body: Record<string, unknown> = { ...cuerpoFechas(fechas, p.start, p.end, p.isAllDay), summary: p.summary };
  if (p.id) body.id = p.id;
  if (p.description) body.description = p.description;
  if (p.location) body.location = p.location;
  if (p.recurrence?.length) body.recurrence = p.recurrence;
  if (p.attendees?.length) body.attendees = p.attendees.map((email) => ({ email }));
  return body;
}

export function conTipoLimpio(body: Record<string, unknown>, ahoraSinHora: boolean): Record<string, unknown> {
  const anular = ahoraSinHora ? { dateTime: null, timeZone: null } : { date: null };
  return {
    ...body,
    start: { ...(body.start as object), ...anular },
    end: { ...(body.end as object), ...anular },
  };
}

export function cuerpoParchar(
  fechas: Pick<DateKit, "zona" | "addDays">,
  p: { start: Date; end: Date; isAllDay: boolean; eraTodoElDia?: boolean; summary?: string; description?: string; location?: string },
): Record<string, unknown> {
  const fechasBody = cuerpoFechas(fechas, p.start, p.end, p.isAllDay);
  const body: Record<string, unknown> = p.eraTodoElDia !== undefined && p.eraTodoElDia !== p.isAllDay
    ? conTipoLimpio({ ...fechasBody }, p.isAllDay)
    : { ...fechasBody };
  if (p.summary !== undefined) body.summary = p.summary;
  if (p.description !== undefined) body.description = p.description;
  if (p.location !== undefined) body.location = p.location;
  return body;
}
