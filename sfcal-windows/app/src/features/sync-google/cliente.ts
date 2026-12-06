import { GDate } from "../fechas";
import { decodificarListaCalendarios, decodificarPagina, type GCalendarListItem, type GEvent } from "./gcal";
import { prefijo, SFError } from "./errores";

export type MetodoGoogle = "GET" | "POST" | "PATCH" | "DELETE";

export interface PeticionGoogle {
  cuenta: string;
  metodo: MetodoGoogle;
  ruta: string;
  query: [string, string][];
  cuerpo?: unknown;
}

export interface RespuestaGoogle {
  estado: number;
  cuerpo: string;
}

export interface ErrorTransporte {
  tipo: string;
  mensaje: string;
}

export type TransporteGoogle = (p: PeticionGoogle) => Promise<RespuestaGoogle>;

export function encId(s: string): string {
  let out = "";
  for (const b of new TextEncoder().encode(s)) {
    const c = String.fromCharCode(b);
    out += /[A-Za-z0-9._-]/.test(c) ? c : `%${b.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  return out;
}

function errorDelTransporte(e: unknown, cuenta: string): unknown {
  if (e && typeof e === "object" && "tipo" in e && "mensaje" in e) {
    const { tipo, mensaje } = e as ErrorTransporte;
    if (tipo === "auth") return SFError.auth(mensaje);
    if (tipo === "sin-token") return SFError.noToken(cuenta);
    return new Error(mensaje);
  }
  return e;
}

export class ClienteGCal {
  constructor(readonly accountId: string, private transporte: TransporteGoogle) {}

  async pedir(ruta: string, o: { query?: Record<string, string>; metodo?: MetodoGoogle; json?: unknown } = {}): Promise<string> {
    let r: RespuestaGoogle;
    try {
      r = await this.transporte({
        cuenta: this.accountId,
        metodo: o.metodo ?? "GET",
        ruta,
        query: Object.entries(o.query ?? {}),
        ...(o.json !== undefined ? { cuerpo: o.json } : {}),
      });
    } catch (e) {
      throw errorDelTransporte(e, this.accountId);
    }
    if (r.estado === 410) throw SFError.gone();
    if (r.estado < 200 || r.estado >= 300) throw SFError.http(r.estado, prefijo(r.cuerpo, 300));
    return r.cuerpo;
  }

  private async json(ruta: string, query: Record<string, string>): Promise<unknown> {
    const texto = await this.pedir(ruta, { query });
    try {
      return JSON.parse(texto);
    } catch {
      throw new Error(`respuesta de Google no es JSON (${ruta})`);
    }
  }

  async calendarList(): Promise<GCalendarListItem[]> {
    return decodificarListaCalendarios(await this.json("users/me/calendarList", { maxResults: "100", showHidden: "false" }));
  }

  async windowEvents(calendarId: string, from: Date, to: Date): Promise<{ events: GEvent[]; syncToken: string | null }> {
    return this.paginar(calendarId, { timeMin: GDate.format(from), timeMax: GDate.format(to) });
  }

  async delta(calendarId: string, syncToken: string): Promise<{ events: GEvent[]; syncToken: string | null }> {
    return this.paginar(calendarId, { syncToken });
  }

  private async paginar(calendarId: string, extra: Record<string, string>): Promise<{ events: GEvent[]; syncToken: string | null }> {
    const all: GEvent[] = [];
    let pageToken: string | undefined;
    let syncToken: string | null = null;
    do {
      const q: Record<string, string> = { singleEvents: "true", showDeleted: "true", ...extra, maxResults: "2500" };
      if (pageToken !== undefined) q.pageToken = pageToken;
      const page = decodificarPagina(await this.json(`calendars/${encId(calendarId)}/events`, q));
      all.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
      if (page.nextSyncToken !== undefined) syncToken = page.nextSyncToken;
    } while (pageToken !== undefined);
    return { events: all, syncToken };
  }
}
