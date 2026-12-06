import { Emisor } from "./emisor";
import { addYears, type OperacionesFecha } from "./fechas";
import { ahora } from "./reloj";

export type ModoVista = "year" | "month" | "week" | "fourDay" | "day" | "agenda" | "tasks" | "kanban";

export interface InfoModo {
  id: ModoVista;
  tecla: string;
  titulo: string;
}

export const MODOS: readonly InfoModo[] = [
  { id: "year", tecla: "1", titulo: "Año" },
  { id: "month", tecla: "2", titulo: "Mes" },
  { id: "week", tecla: "3", titulo: "Semana" },
  { id: "fourDay", tecla: "4", titulo: "4 días" },
  { id: "day", tecla: "5", titulo: "Día" },
  { id: "agenda", tecla: "6", titulo: "Agenda" },
  { id: "tasks", tecla: "Y", titulo: "Tareas" },
  { id: "kanban", tecla: "K", titulo: "Flujo" },
];

export function infoModo(id: ModoVista): InfoModo {
  return MODOS.find((m) => m.id === id) as InfoModo;
}

export const HOUR_HEIGHT_DEFECTO = 60;
export const HOUR_HEIGHT_MIN = 36;
export const HOUR_HEIGHT_MAX = 140;

export function acotarHourHeight(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(v) || v === 0) return HOUR_HEIGHT_DEFECTO;
  return Math.min(Math.max(v, HOUR_HEIGHT_MIN), HOUR_HEIGHT_MAX);
}

export function fontScaleDe(hourHeight: number): number {
  return Math.min(1.35, Math.max(0.9, hourHeight / 60));
}

export interface DraftEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
  calendarId: string;
}

export interface TaskDraft {
  id: string;
  content: string;
  day: Date;
  withTime: boolean;
  time: Date;
}

export function nuevoDraftEvent(p: Omit<DraftEvent, "id" | "title" | "isAllDay"> & Partial<DraftEvent>): DraftEvent {
  return { id: crypto.randomUUID(), title: "", isAllDay: false, ...p };
}

export function nuevoTaskDraft(p: Partial<TaskDraft> = {}): TaskDraft {
  return { id: crypto.randomUUID(), content: "", day: ahora(), withTime: false, time: ahora(), ...p };
}

export type CampoEstado =
  | "mode"
  | "focusDate"
  | "hourHeight"
  | "sidebarVisible"
  | "selectedEventId"
  | "editingEventId"
  | "draft"
  | "taskDraft"
  | "detailTaskId";

export interface CambioEstado {
  campos: ReadonlySet<CampoEstado>;
  animacion: number | null;
}

export type CamposLibres = {
  focusDate: Date;
  sidebarVisible: boolean;
  selectedEventId: string | null;
  editingEventId: string | null;
  draft: DraftEvent | null;
  taskDraft: TaskDraft | null;
  detailTaskId: string | null;
};

interface Campos extends CamposLibres {
  mode: ModoVista;
  hourHeight: number;
}

function igual(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

export class EstadoApp {
  private c: Campos;
  private _previousMode: ModoVista = "week";
  private emisor = new Emisor<CambioEstado>();

  constructor(
    private fechas: OperacionesFecha,
    inicial: { hourHeight?: number; sidebarVisible?: boolean } = {},
  ) {
    this.c = {
      mode: "week",
      focusDate: ahora(),
      hourHeight: acotarHourHeight(inicial.hourHeight),
      sidebarVisible: inicial.sidebarVisible ?? true,
      selectedEventId: null,
      editingEventId: null,
      draft: null,
      taskDraft: null,
      detailTaskId: null,
    };
  }

  get mode(): ModoVista { return this.c.mode; }
  get previousMode(): ModoVista { return this._previousMode; }
  get focusDate(): Date { return new Date(this.c.focusDate.getTime()); }
  get hourHeight(): number { return this.c.hourHeight; }
  get sidebarVisible(): boolean { return this.c.sidebarVisible; }
  get selectedEventId(): string | null { return this.c.selectedEventId; }
  get editingEventId(): string | null { return this.c.editingEventId; }
  get draft(): DraftEvent | null { return this.c.draft; }
  get taskDraft(): TaskDraft | null { return this.c.taskDraft; }
  get detailTaskId(): string | null { return this.c.detailTaskId; }

  get fontScale(): number { return fontScaleDe(this.c.hourHeight); }

  get isEditingSomething(): boolean {
    return this.c.editingEventId !== null || this.c.draft !== null || this.c.taskDraft !== null;
  }

  diasVisibles(): Date[] {
    const n = this.c.mode === "day" ? 1 : this.c.mode === "fourDay" ? 4 : this.c.mode === "week" ? 7 : 0;
    const inicio = this.fechas.startOfDay(this.c.focusDate);
    return Array.from({ length: n }, (_, i) => this.fechas.addDays(inicio, i));
  }

  suscribir(fn: (cambio: CambioEstado) => void): () => void {
    return this.emisor.suscribir(fn);
  }

  poner(parcial: Partial<CamposLibres>, animacion: number | null = null): void {
    this.aplicar(parcial, animacion);
  }

  setMode(m: ModoVista): void {
    const target = m === this.c.mode ? this._previousMode : m;
    if (target === this.c.mode) return;
    this._previousMode = this.c.mode;
    const cambios: Partial<Campos> = { mode: target };
    if (target === "week") cambios.focusDate = this.fechas.startOfWeek(this.c.focusDate);
    this.aplicar(cambios, 0.15);
  }

  step(direction: number): void {
    const f = this.fechas, d = this.c.focusDate;
    const nueva: Record<ModoVista, Date | null> = {
      year: addYears(f, d, direction),
      month: f.addMonths(d, direction),
      week: f.addWeeks(d, direction),
      fourDay: f.addDays(d, direction * 4),
      day: f.addDays(d, direction),
      agenda: f.addDays(d, direction * 7),
      tasks: null,
      kanban: null,
    };
    const r = nueva[this.c.mode];
    if (r) this.aplicar({ focusDate: r }, 0.15);
  }

  goToday(): void {
    const hoy = ahora();
    this.aplicar({ focusDate: this.c.mode === "week" ? this.fechas.startOfWeek(hoy) : hoy }, 0.15);
  }

  scrollDays(direction: number): void {
    this.aplicar({ focusDate: this.fechas.addDays(this.c.focusDate, direction) }, null);
  }

  zoomIn(): void {
    this.aplicar({ hourHeight: Math.min(HOUR_HEIGHT_MAX, Math.round(this.c.hourHeight * 1.15)) }, 0.12);
  }

  zoomOut(): void {
    this.aplicar({ hourHeight: Math.max(HOUR_HEIGHT_MIN, Math.round(this.c.hourHeight / 1.15)) }, 0.12);
  }

  zoomReset(): void {
    this.aplicar({ hourHeight: HOUR_HEIGHT_DEFECTO }, 0.12);
  }

  toggleSidebar(): void {
    this.aplicar({ sidebarVisible: !this.c.sidebarVisible }, 0.15);
  }

  private aplicar(parcial: Partial<Campos>, animacion: number | null): void {
    const campos = new Set<CampoEstado>();
    for (const k of Object.keys(parcial) as CampoEstado[]) {
      const v = parcial[k];
      if (v === undefined || igual(this.c[k], v)) continue;
      (this.c as unknown as Record<string, unknown>)[k] = v instanceof Date ? new Date(v.getTime()) : v;
      campos.add(k);
    }
    if (campos.size) this.emisor.emitir({ campos, animacion });
  }
}
