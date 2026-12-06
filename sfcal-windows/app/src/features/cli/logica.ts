import type { ModoVista } from "../app";
import type { CalEvent, CalendarInfo, SyncHealth } from "../modelo";

export type ModoCli =
  | { modo: "gui" }
  | { modo: "version" }
  | { modo: "sync-once" }
  | { modo: "snapshot"; vista: string; salida: string; light: boolean }
  | { modo: "roundtrip"; calendario: string };

export const HORAS_SNAPSHOT = { lo: 5, hi: 21 } as const;

export function vistaDeSnapshot(vista: string): { modo: ModoVista; composerTarea: boolean } {
  switch (vista) {
    case "day": return { modo: "day", composerTarea: false };
    case "month": return { modo: "month", composerTarea: false };
    case "year": return { modo: "year", composerTarea: false };
    case "4day": return { modo: "fourDay", composerTarea: false };
    case "agenda": return { modo: "agenda", composerTarea: false };
    case "tasks": return { modo: "tasks", composerTarea: false };
    case "kanban":
    case "flujo": return { modo: "kanban", composerTarea: false };
    case "rtask": return { modo: "week", composerTarea: true };
    default: return { modo: "week", composerTarea: false };
  }
}

export function tamanoSnapshot(vista: string): { ancho: number; alto: number } {
  return { ancho: 1600, alto: vista === "month" ? 1000 : 1120 };
}

export function salidaSyncOnce(
  calendarios: readonly CalendarInfo[],
  eventosPorCalendario: Readonly<Record<string, readonly CalEvent[]>>,
  salud: SyncHealth,
): { lineas: string[]; codigo: number } {
  const total = calendarios.reduce((n, c) => n + (eventosPorCalendario[c.id]?.length ?? 0), 0);
  const lineas = [`calendars=${calendarios.length} events=${total}`];
  for (const c of calendarios) lineas.push(`  ${c.summary} [${c.accountId}] → ${eventosPorCalendario[c.id]?.length ?? 0} eventos`);
  if (salud.estado === "error") {
    lineas.push(`errors: ${salud.mensaje.split(" · ").join(" | ")}`);
    return { lineas, codigo: 1 };
  }
  return { lineas, codigo: 0 };
}

export function rfc3339Utc(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export const TITULO_ROUNDTRIP = "Calendario Z round-trip ✓";
export const ESPERA_ROUNDTRIP_MS = 4000;

export function buscarConfirmado(eventos: Readonly<Record<string, readonly CalEvent[]>>, titulo: string): CalEvent | null {
  for (const lista of Object.values(eventos)) {
    const e = lista.find((x) => x.summary === titulo && !x.pending && !x.id.startsWith("tmp-"));
    if (e) return e;
  }
  return null;
}
