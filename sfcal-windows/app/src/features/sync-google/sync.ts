import { ahora, type Tienda } from "../app";
import type { CalEvent, CalendarInfo } from "../modelo";
import { aCalendarInfo, ordenCalendarios, seMuestra } from "./calendarios";
import { ClienteGCal, type TransporteGoogle } from "./cliente";
import { describir, SFError } from "./errores";
import { aplicarDelta, ordenEventos, toCalEvent, type GEvent } from "./gcal";

export const ESPERA_MS = 10_000;

type Resultado = { ok: true; events: GEvent[]; syncToken: string | null; esDelta: boolean } | { ok: false; error: unknown };

export class SyncGoogle {
  private clientes = new Map<string, ClienteGCal>();
  private detener: (() => void) | null = null;

  constructor(private tienda: Tienda, private zona: string, private transporte: TransporteGoogle) {}

  clienteDe(accountId: string): ClienteGCal | null {
    if (!this.tienda.accounts.some((a) => a.id === accountId)) return null;
    let c = this.clientes.get(accountId);
    if (!c) this.clientes.set(accountId, (c = new ClienteGCal(accountId, this.transporte)));
    return c;
  }

  async refreshCalendars(): Promise<void> {
    const merged: CalendarInfo[] = [];
    let anyError: string | null = null;
    for (const account of [...this.tienda.accounts]) {
      const client = this.clienteDe(account.id);
      if (!client) continue;
      try {
        for (const it of await client.calendarList()) if (seMuestra(it)) merged.push(aCalendarInfo(it, account.id));
      } catch (e) {
        anyError = `${account.email}: ${describir(e)}`;
      }
    }
    const vigentes = new Set(merged.map((c) => c.id));
    const huerfanos = Object.keys(this.tienda.syncTokens).filter((id) => !vigentes.has(id));
    const podar = merged.length > 0 && anyError === null && huerfanos.length > 0;
    this.tienda.aplicarSync({
      ...(merged.length ? { calendars: merged.sort(ordenCalendarios) } : {}),
      ...(podar ? { syncTokens: Object.fromEntries(Object.entries(this.tienda.syncTokens).filter(([id]) => vigentes.has(id))) } : {}),
      ...(anyError !== null ? { health: { estado: "error", mensaje: anyError } } : {}),
    });
  }

  async syncAll(): Promise<void> {
    if (this.tienda.calendars.length === 0) {
      await this.refreshCalendars();
      return;
    }
    const failures: string[] = [];
    const from = this.tienda.windowFrom;
    const to = this.tienda.windowTo;
    const tareas: Promise<void>[] = [];
    for (const cal of this.tienda.calendars) {
      const client = this.clienteDe(cal.accountId);
      if (!client) continue;
      const token = this.tienda.syncTokens[cal.id];
      const pedido: Promise<Resultado> = (token !== undefined ? client.delta(cal.id, token) : client.windowEvents(cal.id, from, to)).then(
        (r) => ({ ok: true, ...r, esDelta: token !== undefined }),
        (error) => ({ ok: false, error }),
      );
      tareas.push(pedido.then((r) => this.aplicar(cal.id, r, failures)));
    }
    await Promise.all(tareas);
    if (failures.length === 0) {
      const now = ahora();
      this.tienda.aplicarSync({ lastSyncAt: now, health: { estado: "ok", fecha: now } });
    } else {
      this.tienda.aplicarSync({ health: { estado: "error", mensaje: failures.join(" · ") } });
    }
    await this.tienda.persistir();
  }

  private aplicar(calId: string, r: Resultado, failures: string[]): void {
    const cal = this.tienda.calendar(calId);
    if (!cal) return;
    const tokens = { ...this.tienda.syncTokens };
    if (!r.ok) {
      if (r.error instanceof SFError && r.error.tipo === "gone") {
        delete tokens[calId];
        this.tienda.aplicarSync({ syncTokens: tokens });
      } else failures.push(`${cal.summary}: ${describir(r.error)}`);
      return;
    }
    let lista: CalEvent[] | null = null;
    if (r.esDelta) {
      if (r.events.length) lista = aplicarDelta(this.tienda.eventsByCalendar[calId] ?? [], r.events, calId, cal.accountId, this.zona);
    } else {
      lista = r.events
        .map((g) => toCalEvent(g, calId, cal.accountId, this.zona))
        .filter((e): e is CalEvent => e !== null)
        .sort(ordenEventos);
    }
    if (r.syncToken !== null) tokens[calId] = r.syncToken;
    this.tienda.aplicarSync({
      ...(lista ? { eventsByCalendar: { ...(this.tienda.eventsByCalendar as Record<string, CalEvent[]>), [calId]: lista } } : {}),
      ...(r.syncToken !== null ? { syncTokens: tokens } : {}),
    });
  }

  pedirSync(): Promise<void> {
    return this.syncAll();
  }

  iniciar(o: { esperaMs?: number } = {}): () => void {
    if (this.detener) return this.detener;
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const espera = o.esperaMs ?? ESPERA_MS;
    void (async () => {
      await this.refreshCalendars();
      while (vivo) {
        await this.syncAll();
        if (!vivo) break;
        await new Promise<void>((listo) => { timer = setTimeout(listo, espera); });
      }
    })();
    this.detener = () => {
      vivo = false;
      if (timer) clearTimeout(timer);
      this.detener = null;
    };
    return this.detener;
  }
}
