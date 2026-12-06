import { a2001 } from "./fechas2001";

export type Extra = Record<string, unknown>;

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
  extra?: Extra;
}

export function isObjetivo(c: CalendarInfo): boolean {
  return c.summary.toLowerCase().startsWith("objetivo");
}

export function canWrite(c: CalendarInfo): boolean {
  return c.accessRole === "owner" || c.accessRole === "writer";
}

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
  extra?: Extra;
}

export function duracion(e: CalEvent): number {
  return a2001(e.end) - a2001(e.start);
}

export type SyncHealth = { estado: "syncing" } | { estado: "ok"; fecha: Date } | { estado: "error"; mensaje: string };

export interface EstadoCache {
  calendars: CalendarInfo[];
  events: Record<string, CalEvent[]>;
  syncTokens: Record<string, string>;
  hiddenCalendarIds: string[];
  savedAt: Date;
  extra?: Extra;
}

export const DISTANT_PAST_2001 = -63_114_076_800;

export interface Preferencias {
  dark: boolean;
  hourHeight: number;
  sidebarVisible: boolean;
  todoistVisible: boolean;
  taskDurations: Record<string, number>;
  defaultCalendar: string | null;
  mirrorCalendar: string | null;
}


export interface TodoTask {
  id: string;
  content: string;
  description: string;
  labels: string[];
  projectId?: string;
  sectionId?: string;
  due?: Date;
  hasTime: boolean;
  priority: number;
  durationMin?: number;
  pendingDone: boolean;
}

export interface TodoNewTask {
  content: string;
  description: string;
  projectId?: string;
  priority: number;
  labels: string[];
  due?: Date;
  hasTime: boolean;
  durationMin?: number;
}

export interface TodoProject {
  id: string;
  name: string;
}

export interface TodoSection {
  id: string;
  name: string;
  projectId: string;
}
