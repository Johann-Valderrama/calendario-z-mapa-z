export interface CalAccount {
  id: string;
  email: string;
}

export interface CalendarInfo {
  id: string;
  accountId: string;
  summary: string;
  bgColorHex: string;
  fgColorHex: string;
  accessRole: string;
  isPrimary: boolean;
}

export type NivelObjetivo = "MES" | "SEMANA" | "DÍA";

export const isObjetivo = (c: Pick<CalendarInfo, "summary">): boolean => c.summary.toLowerCase().startsWith("objetivo");

export function nivelObjetivo(c: Pick<CalendarInfo, "summary">): NivelObjetivo {
  const s = c.summary.toLowerCase();
  if (s.includes("semana")) return "SEMANA";
  if (s.includes("mes")) return "MES";
  return "DÍA";
}

export const canWrite = (c: Pick<CalendarInfo, "accessRole">): boolean => c.accessRole === "owner" || c.accessRole === "writer";

export interface CalEvent {
  id: string;
  calendarId: string;
  accountId: string;
  summary: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
  status: string;
  recurringEventId?: string;
  etag?: string;
  notes?: string;
  location?: string;
  updated?: Date;
  pending: boolean;
}

export const duration = (e: Pick<CalEvent, "start" | "end">): number => (e.end.getTime() - e.start.getTime()) / 1000;
