import type { App } from "../app";
import { ahora } from "../app";
import type { TodoNewTask, TodoProject, TodoSection, TodoTask } from "../modelo";
import { ErrorTodoist, type ClienteTodoist } from "./cliente";
import { canon } from "./fechas-todoist";

export type ResultadoTarea =
  | { resultado: "confirmado"; tarea: TodoTask; completada?: boolean }
  | { resultado: "rechazado"; mensaje: string; reintentarEnS?: number }
  | { resultado: "incierto"; mensaje: string }
  | { resultado: "no-existe"; mensaje: string };

export function resultadoDeFallo(e: unknown): Exclude<ResultadoTarea, { resultado: "confirmado" }> {
  const mensaje = e instanceof Error ? e.message : String(e);
  if (!(e instanceof ErrorTodoist)) return { resultado: "incierto", mensaje };
  if (e.codigo === 429) return { resultado: "rechazado", mensaje, reintentarEnS: 30 };
  if (e.codigo === 404) return { resultado: "no-existe", mensaje };
  return e.codigo >= 500 ? { resultado: "incierto", mensaje } : { resultado: "rechazado", mensaje };
}

export interface TareasDeUnDia {
  conHora: TodoTask[];
  sinHora: TodoTask[];
}

export interface ContextoEspejo {
  tasks: readonly TodoTask[];
  from: Date;
  to: Date;
}

export interface CambiosDeTarea {
  content: string;
  priority: number;
  due?: Date;
  hasTime: boolean;
  durationMin?: number;
  description?: string;
  labels?: string[];
}

const VUELTA_MS = 10_000;
const VUELTAS_POR_SYNC = 3;
const VUELTAS_METADATOS = 30;

const VACIO: TareasDeUnDia = { conHora: [], sinHora: [] };
const texto = (e: unknown) => (e instanceof Error ? e.message : String(e));
const recortar = (s: string) => s.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");

function porFecha(a: TodoTask, b: TodoTask): number {
  const da = a.due?.getTime() ?? -Infinity;
  const db = b.due?.getTime() ?? -Infinity;
  return da === db ? 0 : da < db ? -1 : 1;
}

function ordenAllTasks(a: TodoTask, b: TodoTask): number {
  const da = a.due?.getTime() ?? Infinity;
  const db = b.due?.getTime() ?? Infinity;
  return da !== db ? (da < db ? -1 : 1) : b.priority - a.priority;
}

export class EstadoTodoist {
  private _tasks: TodoTask[] = [];
  private _allTasks: TodoTask[] = [];
  private _projects: TodoProject[] = [];
  private _sections: TodoSection[] = [];
  private _doneToday: TodoTask[] = [];
  private _labels: string[] = [];
  private _error: string | null = null;
  private tick = 0;
  private sincronizando = false;
  private oyentes = new Set<() => void>();
  private espejo: ((c: ContextoEspejo) => Promise<void> | void) | null = null;

  constructor(
    private app: Pick<App, "fechas" | "preferencias" | "tienda">,
    private cliente: ClienteTodoist | null,
  ) {
    app.preferencias.suscribir((claves) => claves.has("todoistVisible") && this.emitir());
  }


  get disponible(): boolean { return this.cliente !== null; }
  get tasks(): readonly TodoTask[] { return this._tasks; }
  get allTasks(): readonly TodoTask[] { return this._allTasks; }
  get projects(): readonly TodoProject[] { return this._projects; }
  get sections(): readonly TodoSection[] { return this._sections; }
  get doneToday(): readonly TodoTask[] { return this._doneToday; }
  get labels(): readonly string[] { return this._labels; }
  get error(): string | null { return this._error; }
  get hayError(): boolean { return this._error !== null; }
  get visible(): boolean { return this.app.preferencias.actual.todoistVisible; }

  tasksOn(dia: Date): TareasDeUnDia {
    return this.visible ? this.tasksOnSinFiltro(dia) : VACIO;
  }

  tasksOnSinFiltro(dia: Date): TareasDeUnDia {
    const f = this.app.fechas;
    const ini = f.startOfDay(dia).getTime();
    const fin = f.addDays(f.startOfDay(dia), 1).getTime();
    const delDia = this._tasks.filter((t) => t.due !== undefined && t.due.getTime() >= ini && t.due.getTime() < fin);
    return { conHora: delDia.filter((t) => t.hasTime), sinHora: delDia.filter((t) => !t.hasTime) };
  }

  tasksDueToday(): number {
    const t = this.tasksOn(ahora());
    return t.conHora.length + t.sinHora.length;
  }

  suscribir(fn: () => void): () => void {
    this.oyentes.add(fn);
    return () => { this.oyentes.delete(fn); };
  }

  ponerEspejo(fn: (c: ContextoEspejo) => Promise<void> | void): () => void {
    this.espejo = fn;
    return () => { if (this.espejo === fn) this.espejo = null; };
  }


  iniciar(o: { vueltaMs?: number } = {}): () => void {
    if (!this.cliente) return () => {};
    let activo = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    void this.syncTodoist().then(() => {
      if (!activo) return;
      void this.vuelta();
      timer = setInterval(() => void this.vuelta(), o.vueltaMs ?? VUELTA_MS);
    });
    return () => {
      activo = false;
      if (timer) clearInterval(timer);
    };
  }

  async vuelta(): Promise<void> {
    this.tick += 1;
    if (this.tick % VUELTAS_POR_SYNC === 0 && !this.sincronizando) await this.syncTodoist();
  }

  async syncTodoist(): Promise<void> {
    const c = this.cliente;
    if (!c) return;
    this.sincronizando = true;
    try {
      if (this._projects.length === 0 || this.tick % VUELTAS_METADATOS === 0) {
        try { this._projects = await c.projects(); } catch { }
        try { this._labels = await c.labelNames(); } catch { }
      }
      try { this._sections = await c.sections(); } catch { }
      try { this._doneToday = await c.completedToday(ahora()); } catch { }
      try {
        const todas = await c.activeTasks();
        this._allTasks = [...todas].sort(ordenAllTasks);
        const desde = this.app.tienda.windowFrom;
        const hasta = this.app.tienda.windowTo;
        const pendientes = new Set(this._tasks.filter((t) => t.pendingDone).map((t) => t.id));
        const duraciones = { ...this.app.preferencias.actual.taskDurations };
        const traidas = todas
          .filter((t) => t.due !== undefined && t.due >= desde && t.due <= hasta && !pendientes.has(t.id))
          .sort(porFecha)
          .map((t) => (t.durationMin === undefined && duraciones[t.id] !== undefined ? { ...t, durationMin: duraciones[t.id] } : t));
        const vivas = new Set(traidas.map((t) => t.id));
        const podadas = Object.fromEntries(Object.entries(duraciones).filter(([id]) => vivas.has(id)));
        void this.app.preferencias.cambiar({ taskDurations: podadas });
        this._tasks = traidas;
        this._error = null;
        await this.reconciliar();
      } catch (e) {
        this._error = texto(e);
      }
    } finally {
      this.sincronizando = false;
      this.emitir();
    }
  }


  async createTask(nt: TodoNewTask): Promise<void> {
    const c = this.cliente;
    if (!c) return;
    await this.crear(nt, `tmp-${crypto.randomUUID().toUpperCase()}`, (b) => c.create(b), false);
  }

  async crearConClave(nt: TodoNewTask, uuid: string): Promise<ResultadoTarea> {
    const c = this.cliente;
    if (!c) return { resultado: "rechazado", mensaje: "Todoist no está conectado" };
    const tempId = `tmp-${uuid}`;
    return this.crear(nt, tempId, (b) => c.crearSync(b, uuid, tempId), true);
  }

  private async crear(nt: TodoNewTask, idTemporal: string, escribir: (b: TodoNewTask) => Promise<TodoTask>, mantenerSiIncierto: boolean): Promise<ResultadoTarea> {
    const borrador = { ...nt, content: recortar(nt.content) };
    if (!borrador.content) return { resultado: "rechazado", mensaje: "el título está vacío" };
    const temporal: TodoTask = {
      id: idTemporal, content: borrador.content, description: "", labels: [],
      due: borrador.due, hasTime: borrador.hasTime, priority: borrador.priority, durationMin: borrador.durationMin,
      pendingDone: false,
    };
    this._tasks = [...this._tasks.filter((t) => t.id !== idTemporal), temporal].sort(porFecha);
    this.emitir();
    try {
      let real = await escribir(borrador);
      if (real.durationMin === undefined && borrador.hasTime && borrador.durationMin !== undefined) {
        real = { ...real, durationMin: borrador.durationMin };
        this.guardarDuracion(real.id, borrador.durationMin);
      }
      this._tasks = this._tasks.filter((t) => t.id !== temporal.id);
      if (real.due && real.due >= this.app.tienda.windowFrom && real.due <= this.app.tienda.windowTo) {
        this._tasks = [...this._tasks, real].sort(porFecha);
      }
      this.emitir();
      this.app.tienda.showBanner(`✓ "${borrador.content}" creada en Todoist`);
      await this.reconciliar();
      return { resultado: "confirmado", tarea: real };
    } catch (e) {
      const r = resultadoDeFallo(e);
      if (mantenerSiIncierto && r.resultado === "incierto") return r;
      this._tasks = this._tasks.filter((t) => t.id !== temporal.id);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó crear "${borrador.content}": ${texto(e)}`);
      return r;
    }
  }

  async tareaPorId(id: string): Promise<{ tarea: TodoTask; completada: boolean } | null> {
    const c = this.cliente;
    if (!c) return null;
    try {
      return await c.tarea(id);
    } catch (e) {
      if (e instanceof ErrorTodoist && e.codigo === 404) return null;
      throw e;
    }
  }

  async completarConClave(task: TodoTask, uuid: string): Promise<ResultadoTarea> {
    const c = this.cliente;
    if (!c) return { resultado: "rechazado", mensaje: "Todoist no está conectado" };
    this.marcarPendiente(task.id, true);
    this.emitir();
    try {
      await c.cerrarSync(task.id, uuid);
      this._tasks = this._tasks.filter((t) => t.id !== task.id);
      this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
      this._doneToday = [task, ...this._doneToday.filter((t) => t.id !== task.id)];
      this.emitir();
      this.app.tienda.showBanner(`✓ "${task.content}" completada en Todoist`);
      return { resultado: "confirmado", tarea: task, completada: true };
    } catch (e) {
      const r = resultadoDeFallo(e);
      if (r.resultado === "incierto") return r;
      this.marcarPendiente(task.id, false);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó completar "${task.content}": ${texto(e)}`);
      return r;
    }
  }

  async borrarConClave(task: TodoTask, uuid: string): Promise<ResultadoTarea> {
    const c = this.cliente;
    if (!c) return { resultado: "rechazado", mensaje: "Todoist no está conectado" };
    this._tasks = this._tasks.filter((t) => t.id !== task.id);
    this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
    this.emitir();
    try {
      await c.borrarSync(task.id, uuid);
      this.app.tienda.showBanner(`"${task.content}" eliminada de Todoist`);
      await this.reconciliar();
      return { resultado: "confirmado", tarea: task };
    } catch (e) {
      const r = resultadoDeFallo(e);
      if (r.resultado === "incierto" || r.resultado === "no-existe") return r;
      this._tasks = [...this._tasks, task].sort(porFecha);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó eliminar "${task.content}": ${texto(e)}`);
      return r;
    }
  }

  async reabrirConClave(task: TodoTask, uuid: string): Promise<ResultadoTarea> {
    const c = this.cliente;
    if (!c) return { resultado: "rechazado", mensaje: "Todoist no está conectado" };
    try {
      await c.reabrirSync(task.id, uuid);
    } catch (e) {
      const r = resultadoDeFallo(e);
      if (r.resultado !== "incierto") this.app.tienda.showBanner(`Todoist rechazó reabrir "${task.content}": ${texto(e)}`);
      return r;
    }
    this._doneToday = this._doneToday.filter((t) => t.id !== task.id);
    this.app.tienda.showBanner(`↩︎ "${task.content}" reabierta`);
    await this.syncTodoist();
    return { resultado: "confirmado", tarea: { ...task, pendingDone: false }, completada: false };
  }

  async updateTask(task: TodoTask, cambios: CambiosDeTarea): Promise<void> {
    const c = this.cliente;
    if (!c || task.pendingDone) return;
    const original = this._tasks.find((t) => t.id === task.id) ?? task;
    const optimista: TodoTask = {
      ...original, content: cambios.content, priority: cambios.priority, due: cambios.due, hasTime: cambios.hasTime,
      durationMin: cambios.hasTime ? cambios.durationMin : undefined,
      ...(cambios.description !== undefined ? { description: cambios.description } : {}),
      ...(cambios.labels !== undefined ? { labels: cambios.labels } : {}),
    };
    this.reemplazar(task.id, optimista);
    if (cambios.hasTime && cambios.durationMin !== undefined) this.guardarDuracion(task.id, cambios.durationMin);
    else this.guardarDuracion(task.id, null);
    this.emitir();
    try {
      let real = await c.update(task.id, {
        content: cambios.content, priority: cambios.priority, due: cambios.due, hasTime: cambios.hasTime,
        description: cambios.description, labels: cambios.labels,
      });
      if (real.durationMin === undefined) real = { ...real, durationMin: this.app.preferencias.actual.taskDurations[task.id] };
      this.reemplazar(task.id, real);
      this.emitir();
      this.app.tienda.showBanner(`✓ "${cambios.content}" actualizada en Todoist`);
      await this.reconciliar();
    } catch (e) {
      this.reemplazar(task.id, original);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó el cambio en "${cambios.content}": ${texto(e)}`);
    }
  }

  async deleteTask(task: TodoTask): Promise<void> {
    const c = this.cliente;
    if (!c || task.pendingDone) return;
    this._tasks = this._tasks.filter((t) => t.id !== task.id);
    this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
    this.emitir();
    try {
      await c.delete(task.id);
      this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
      this.emitir();
      this.app.tienda.showBanner(`"${task.content}" eliminada de Todoist`);
      await this.reconciliar();
    } catch (e) {
      this._tasks = [...this._tasks, task].sort(porFecha);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó eliminar "${task.content}": ${texto(e)}`);
    }
  }

  async completeTask(task: TodoTask): Promise<void> {
    const c = this.cliente;
    if (!c || task.pendingDone) return;
    this.marcarPendiente(task.id, true);
    this.emitir();
    try {
      await c.close(task.id);
      this._tasks = this._tasks.filter((t) => t.id !== task.id);
      this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
      this._doneToday = [task, ...this._doneToday];
      this.emitir();
      this.app.tienda.showBanner(`✓ "${task.content}" completada en Todoist`);
    } catch (e) {
      this.marcarPendiente(task.id, false);
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó completar "${task.content}": ${texto(e)}`);
    }
  }

  async moveTask(task: TodoTask, columna: string | null): Promise<void> {
    const c = this.cliente;
    if (!c || task.pendingDone) return;
    const original = task.sectionId;
    const aplicar = (sid: string | undefined) => {
      this._allTasks = this._allTasks.map((t) => (t.id === task.id ? { ...t, sectionId: sid } : t));
      this._tasks = this._tasks.map((t) => (t.id === task.id ? { ...t, sectionId: sid } : t));
      this.emitir();
    };
    const rechazo = (e: unknown) => {
      aplicar(original);
      this.app.tienda.showBanner(`Todoist rechazó mover "${task.content}": ${texto(e)}`);
    };
    if (columna === null) {
      if (task.projectId === undefined) return;
      aplicar(undefined);
      try { await c.moveToProjectRoot(task.id, task.projectId); } catch (e) { rechazo(e); }
      return;
    }
    const cn = canon(columna);
    const sec = this._sections.find((s) => s.projectId === task.projectId && canon(s.name) === cn);
    if (sec) {
      aplicar(sec.id);
      try { await c.moveToSection(task.id, sec.id); } catch (e) { rechazo(e); }
      return;
    }
    if (task.projectId === undefined) return;
    try {
      const nueva = await c.createSection(columna, task.projectId);
      this._sections = [...this._sections, nueva];
      aplicar(nueva.id);
      await c.moveToSection(task.id, nueva.id);
    } catch (e) {
      rechazo(e);
    }
  }

  async reopenTask(task: TodoTask, columna: string | null): Promise<void> {
    const c = this.cliente;
    if (!c) return;
    this._doneToday = this._doneToday.filter((t) => t.id !== task.id);
    const revivida: TodoTask = { ...task, pendingDone: false };
    this._allTasks = [...this._allTasks, revivida];
    this.emitir();
    try {
      await c.reopen(task.id);
      const mover = this.moveTask(revivida, columna);
      this.app.tienda.showBanner(`↩︎ "${task.content}" reabierta`);
      await mover;
      await this.syncTodoist();
    } catch (e) {
      this._allTasks = this._allTasks.filter((t) => t.id !== task.id);
      this._doneToday = [task, ...this._doneToday];
      this.emitir();
      this.app.tienda.showBanner(`Todoist rechazó reabrir "${task.content}": ${texto(e)}`);
    }
  }


  private emitir(): void {
    for (const fn of [...this.oyentes]) {
      try { fn(); } catch (e) { console.error("[sfcal] un oyente de Todoist falló:", e); }
    }
  }

  private reemplazar(id: string, t: TodoTask): void {
    this._tasks = this._tasks.map((x) => (x.id === id ? t : x)).sort(porFecha);
    this._allTasks = this._allTasks.map((x) => (x.id === id ? t : x));
  }

  private marcarPendiente(id: string, valor: boolean): void {
    this._tasks = this._tasks.map((t) => (t.id === id ? { ...t, pendingDone: valor } : t));
    this._allTasks = this._allTasks.map((t) => (t.id === id ? { ...t, pendingDone: valor } : t));
  }

  private guardarDuracion(id: string, minutos: number | null): void {
    const d = { ...this.app.preferencias.actual.taskDurations };
    if (minutos === null) delete d[id];
    else d[id] = minutos;
    void this.app.preferencias.cambiar({ taskDurations: d });
  }

  private async reconciliar(): Promise<void> {
    if (!this.espejo) return;
    try {
      await this.espejo({ tasks: this._tasks, from: this.app.tienda.windowFrom, to: this.app.tienda.windowTo });
    } catch (e) {
      console.warn("[sfcal] el espejo de tareas falló:", texto(e));
    }
  }
}
