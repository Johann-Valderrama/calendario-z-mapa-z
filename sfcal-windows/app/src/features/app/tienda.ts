import {
  a2001, desde2001, DISTANT_PAST_2001, isObjetivo, canWrite,
  type CalAccount, type CalEvent, type CalendarInfo, type EstadoCache, type Extra, type SyncHealth,
} from "../modelo";
import { Emisor } from "./emisor";
import type { OperacionesFecha } from "./fechas";
import { ahora } from "./reloj";

export interface AlmacenTienda {
  leerCache(): Promise<EstadoCache | null>;
  guardarCache(estado: EstadoCache): Promise<void>;
  listarCuentas(): Promise<CalAccount[]>;
  todoistDisponible(): Promise<boolean>;
}

export type CampoTienda = "calendars" | "events" | "hidden" | "syncTokens" | "health" | "banner" | "cuentas";

export type EstadoCarga = "pendiente" | "cargada" | "sin-cache" | "cache-rota";

export interface Hito {
  nivel: "MES" | "SEMANA" | "DÍA";
  evento: CalEvent;
}

export interface CambiosSync {
  calendars?: CalendarInfo[];
  eventsByCalendar?: Record<string, CalEvent[]>;
  syncTokens?: Record<string, string>;
  health?: SyncHealth;
  lastSyncAt?: Date | null;
}

const orden = (a: CalEvent, b: CalEvent) =>
  a.start.getTime() !== b.start.getTime() ? a.start.getTime() - b.start.getTime() : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export class Tienda {
  private _calendars: CalendarInfo[] = [];
  private _events: Record<string, CalEvent[]> = {};
  private _hidden = new Set<string>();
  private _syncTokens: Record<string, string> = {};
  private _health: SyncHealth = { estado: "syncing" };
  private _lastSyncAt: Date | null = null;
  private _banner: string | null = null;
  private _accounts: CalAccount[] = [];
  private _todoistAvailable = false;
  private _carga: EstadoCarga = "pendiente";
  private _errorCarga: string | null = null;
  private _ultimoErrorGuardar: string | null = null;
  private extraCache: Extra | undefined;
  private temporizadorBanner: ReturnType<typeof setTimeout> | null = null;
  private colaGuardar: Promise<void> = Promise.resolve();
  private emisor = new Emisor<ReadonlySet<CampoTienda>>();

  constructor(
    private almacen: AlmacenTienda,
    private fechas: OperacionesFecha,
    private calendarioGuardado: () => string | null = () => null,
  ) {}

  async cargar(): Promise<void> {
    const [cache, cuentas, todoist] = await Promise.allSettled([
      this.almacen.leerCache(),
      this.almacen.listarCuentas(),
      this.almacen.todoistDisponible(),
    ]);
    if (cache.status === "rejected") {
      this._carga = "cache-rota";
      this._errorCarga = String(cache.reason instanceof Error ? cache.reason.message : cache.reason);
      console.warn("[sfcal] caché ignorada:", this._errorCarga);
    } else if (cache.value === null) {
      this._carga = "sin-cache";
    } else {
      const c = cache.value;
      this._carga = "cargada";
      this._calendars = c.calendars;
      this._events = Object.fromEntries(Object.entries(c.events).map(([k, l]) => [k, [...l]]));
      this._syncTokens = { ...c.syncTokens };
      this._hidden = new Set(c.hiddenCalendarIds);
      this.extraCache = c.extra;
      if (a2001(c.savedAt) > DISTANT_PAST_2001) {
        this._lastSyncAt = c.savedAt;
        this._health = { estado: "ok", fecha: c.savedAt };
      }
    }
    this._accounts = cuentas.status === "fulfilled" ? cuentas.value : [];
    this._todoistAvailable = todoist.status === "fulfilled" ? todoist.value : false;
    this.emitir("calendars", "events", "hidden", "syncTokens", "health", "cuentas");
  }


  get carga(): EstadoCarga { return this._carga; }
  get errorCarga(): string | null { return this._errorCarga; }
  get ultimoErrorGuardar(): string | null { return this._ultimoErrorGuardar; }
  get calendars(): readonly CalendarInfo[] { return this._calendars; }
  get eventsByCalendar(): Readonly<Record<string, readonly CalEvent[]>> { return this._events; }
  get hiddenCalendarIds(): ReadonlySet<string> { return this._hidden; }
  get syncTokens(): Readonly<Record<string, string>> { return this._syncTokens; }
  get health(): SyncHealth { return this._health; }
  get lastSyncAt(): Date | null { return this._lastSyncAt; }
  get banner(): string | null { return this._banner; }
  get accounts(): readonly CalAccount[] { return this._accounts; }
  get todoistAvailable(): boolean { return this._todoistAvailable; }

  totalEventos(): number {
    return Object.values(this._events).reduce((n, l) => n + l.length, 0);
  }

  get windowFrom(): Date { return this.fechas.addDays(this.fechas.startOfDay(ahora()), -90); }
  get windowTo(): Date { return this.fechas.addDays(this.fechas.startOfDay(ahora()), 400); }

  visibleCalendars(): CalendarInfo[] {
    return this._calendars.filter((c) => !this._hidden.has(c.id));
  }

  calendar(id: string): CalendarInfo | null {
    return this._calendars.find((c) => c.id === id) ?? null;
  }

  event(byId: string): CalEvent | null {
    for (const l of Object.values(this._events)) {
      const e = l.find((x) => x.id === byId);
      if (e) return e;
    }
    return null;
  }

  events(on: Date, includeObjetivos = false): CalEvent[] {
    const ini = this.fechas.startOfDay(on).getTime();
    const fin = this.fechas.addDays(this.fechas.startOfDay(on), 1).getTime();
    const out: CalEvent[] = [];
    for (const cal of this.visibleCalendars()) {
      if (!includeObjetivos && isObjetivo(cal)) continue;
      for (const e of this._events[cal.id] ?? []) if (e.start.getTime() < fin && e.end.getTime() > ini) out.push(e);
    }
    return out.sort(orden);
  }

  objetivos(covering: Date): Hito[] {
    const ini = this.fechas.startOfDay(covering).getTime();
    const fin = this.fechas.addDays(this.fechas.startOfDay(covering), 1).getTime();
    const out: Hito[] = [];
    for (const cal of this._calendars) {
      if (!isObjetivo(cal) || this._hidden.has(cal.id)) continue;
      const n = cal.summary.toLowerCase();
      const nivel: Hito["nivel"] = n.includes("semana") ? "SEMANA" : n.includes("mes") ? "MES" : "DÍA";
      for (const e of this._events[cal.id] ?? []) if (e.start.getTime() < fin && e.end.getTime() > ini) out.push({ nivel, evento: e });
    }
    const rango = { MES: 0, SEMANA: 1, DÍA: 2 };
    return out.sort((a, b) => rango[a.nivel] - rango[b.nivel]);
  }

  defaultWritableCalendar(): CalendarInfo | null {
    const guardado = this.calendarioGuardado();
    const g = guardado ? this.calendar(guardado) : null;
    if (g && canWrite(g)) return g;
    return this._calendars.find((c) => c.isPrimary && canWrite(c)) ?? this._calendars.find(canWrite) ?? null;
  }

  suscribir(fn: (campos: ReadonlySet<CampoTienda>) => void): () => void {
    return this.emisor.suscribir(fn);
  }


  toggleCalendar(id: string): void {
    if (this._hidden.has(id)) this._hidden.delete(id);
    else this._hidden.add(id);
    this.emitir("hidden");
    void this.persistir();
  }

  showBanner(text: string): void {
    this._banner = text;
    if (this.temporizadorBanner) clearTimeout(this.temporizadorBanner);
    this.temporizadorBanner = setTimeout(() => {
      this.temporizadorBanner = null;
      this._banner = null;
      this.emitir("banner");
    }, 5000);
    this.emitir("banner");
  }

  upsertLocal(event: CalEvent): void {
    const lista = (this._events[event.calendarId] ?? []).filter((e) => e.id !== event.id);
    lista.push(event);
    lista.sort(orden);
    this._events = { ...this._events, [event.calendarId]: lista };
    this.emitir("events");
  }

  removeLocal(event: CalEvent): void {
    const lista = this._events[event.calendarId];
    if (!lista) return;
    this._events = { ...this._events, [event.calendarId]: lista.filter((e) => e.id !== event.id) };
    this.emitir("events");
  }

  aplicarSync(c: CambiosSync): void {
    const campos: CampoTienda[] = [];
    if (c.calendars) { this._calendars = c.calendars; campos.push("calendars"); }
    if (c.eventsByCalendar) { this._events = { ...c.eventsByCalendar }; campos.push("events"); }
    if (c.syncTokens) { this._syncTokens = { ...c.syncTokens }; campos.push("syncTokens"); }
    if (c.health) { this._health = c.health; campos.push("health"); }
    if (c.lastSyncAt !== undefined) { this._lastSyncAt = c.lastSyncAt; campos.push("health"); }
    if (campos.length) this.emitir(...campos);
  }

  persistir(): Promise<void> {
    const copia: EstadoCache = {
      calendars: [...this._calendars],
      events: Object.fromEntries(Object.entries(this._events).map(([k, l]) => [k, [...l]])),
      syncTokens: { ...this._syncTokens },
      hiddenCalendarIds: [...this._hidden],
      savedAt: this._lastSyncAt ?? desde2001(DISTANT_PAST_2001),
    };
    if (this.extraCache) copia.extra = this.extraCache;
    this.colaGuardar = this.colaGuardar.then(() =>
      this.almacen.guardarCache(copia).then(
        () => { this._ultimoErrorGuardar = null; },
        (e) => {
          this._ultimoErrorGuardar = String(e instanceof Error ? e.message : e);
          console.warn("[sfcal] no se pudo guardar la caché:", this._ultimoErrorGuardar);
        },
      ),
    );
    return this.colaGuardar;
  }

  private emitir(...campos: CampoTienda[]): void {
    this.emisor.emitir(new Set(campos));
  }
}
