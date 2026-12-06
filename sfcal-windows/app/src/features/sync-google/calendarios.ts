import type { CalendarInfo } from "../modelo";
import type { GCalendarListItem } from "./gcal";

export const MARCA_ESPEJO = "Tareas · Todoist";

export function seMuestra(it: GCalendarListItem): boolean {
  return it.hidden !== true && (it.summary ?? "") !== MARCA_ESPEJO;
}

export function aCalendarInfo(it: GCalendarListItem, accountId: string): CalendarInfo {
  const isPrimary = it.primary ?? false;
  return {
    id: it.id,
    accountId,
    summary: isPrimary ? (accountId === "personal" ? "Personal" : "Principal") : (it.summaryOverride ?? it.summary ?? it.id),
    bgColorHex: it.backgroundColor ?? "#8C27F1",
    fgColorHex: it.foregroundColor ?? "#ffffff",
    accessRole: it.accessRole ?? "reader",
    isPrimary,
  };
}

const colador = new Intl.Collator("es", { sensitivity: "accent" });

export function ordenCalendarios(a: CalendarInfo, b: CalendarInfo): number {
  if (a.accountId !== b.accountId) return a.accountId < b.accountId ? -1 : 1;
  if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
  return colador.compare(a.summary, b.summary);
}
