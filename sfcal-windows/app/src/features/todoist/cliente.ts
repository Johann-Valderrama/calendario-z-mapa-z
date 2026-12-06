import type { DateKit } from "../fechas";
import { GDate } from "../fechas";
import type { TodoNewTask, TodoProject, TodoSection, TodoTask } from "../modelo";
import { formatoIngenuo, parseDue } from "./fechas-todoist";

export interface PeticionTodoist {
  metodo: "GET" | "POST";
  ruta: string;
  cuerpo?: unknown;
}

export interface RespuestaTodoist {
  estado: number;
  cuerpo: string;
}

export type Transporte = (p: PeticionTodoist) => Promise<RespuestaTodoist>;

export class ErrorTodoist extends Error {
  constructor(readonly codigo: number, cuerpo: string) {
    super(`HTTP ${codigo}: ${Array.from(cuerpo).slice(0, 200).join("")}`);
    this.name = "ErrorTodoist";
  }
}

interface BrutaTarea {
  id?: unknown;
  content?: unknown;
  description?: string | null;
  labels?: string[] | null;
  project_id?: string | null;
  section_id?: string | null;
  due?: { date?: string | null } | null;
  priority?: number | null;
  duration?: { amount?: number | null; unit?: string | null } | null;
}

export function aTarea(r: BrutaTarea, kit: DateKit): TodoTask {
  if (typeof r?.id !== "string" || typeof r.content !== "string") {
    throw new Error("Respuesta de Todoist no válida: una tarea llegó sin id o sin content");
  }
  let due: Date | undefined;
  let hasTime = false;
  const raw = r.due?.date;
  if (typeof raw === "string") {
    const p = parseDue(raw, kit);
    if (p) {
      due = p.fecha;
      hasTime = p.hasTime;
    }
  }
  const amount = r.duration?.amount;
  const durationMin = typeof amount === "number" ? (r.duration?.unit === "day" ? amount * 24 * 60 : amount) : undefined;
  return {
    id: r.id,
    content: r.content,
    description: r.description ?? "",
    labels: r.labels ?? [],
    projectId: r.project_id ?? undefined,
    sectionId: r.section_id ?? undefined,
    due,
    hasTime,
    priority: r.priority ?? 1,
    durationMin,
    pendingDone: false,
  };
}

function codificar(cursor: string): string {
  return Array.from(cursor)
    .map((c) => (/[\p{L}\p{N}]/u.test(c) ? c : [...new TextEncoder().encode(c)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`).join("")))
    .join("");
}

export interface CambiosTarea {
  content: string;
  priority: number;
  due?: Date;
  hasTime: boolean;
  description?: string;
  labels?: string[];
}

export class ClienteTodoist {
  constructor(private transporte: Transporte, private kit: DateKit) {}

  private async pedir(ruta: string, metodo: "GET" | "POST" = "GET", cuerpo?: unknown): Promise<string> {
    const r = await this.transporte({ metodo, ruta, ...(cuerpo === undefined ? {} : { cuerpo }) });
    if (r.estado < 200 || r.estado > 299) throw new ErrorTodoist(r.estado, r.cuerpo);
    return r.cuerpo;
  }

  private async json<T>(ruta: string, metodo: "GET" | "POST" = "GET", cuerpo?: unknown): Promise<T> {
    const texto = await this.pedir(ruta, metodo, cuerpo);
    try {
      return JSON.parse(texto) as T;
    } catch {
      throw new Error("Respuesta de Todoist no válida: no es JSON");
    }
  }

  private campoFecha(due: Date, hasTime: boolean): Record<string, string> {
    return hasTime
      ? { due_datetime: formatoIngenuo(new Date(Math.floor(due.getTime() / 60_000) * 60_000), this.kit) }
      : { due_date: GDate.formatDay(due, this.kit.zona) };
  }

  async create(nt: TodoNewTask): Promise<TodoTask> {
    const cuerpo: Record<string, unknown> = { content: nt.content, priority: nt.priority };
    if (nt.description) cuerpo.description = nt.description;
    if (nt.projectId !== undefined) cuerpo.project_id = nt.projectId;
    if (nt.labels.length) cuerpo.labels = nt.labels;
    if (nt.due) {
      Object.assign(cuerpo, this.campoFecha(nt.due, nt.hasTime));
      if (nt.hasTime && nt.durationMin !== undefined && nt.durationMin > 0) {
        cuerpo.duration = nt.durationMin;
        cuerpo.duration_unit = "minute";
      }
    }
    return aTarea(await this.json<BrutaTarea>("tasks", "POST", cuerpo), this.kit);
  }

  async activeTasks(): Promise<TodoTask[]> {
    const out: TodoTask[] = [];
    let cursor: string | null | undefined;
    for (let i = 0; i < 10; i++) {
      const ruta = `tasks?limit=200${cursor ? `&cursor=${codificar(cursor)}` : ""}`;
      const pagina = await this.json<{ results?: BrutaTarea[] | null; next_cursor?: string | null }>(ruta);
      out.push(...(pagina.results ?? []).map((r) => aTarea(r, this.kit)));
      cursor = pagina.next_cursor;
      if (!cursor) break;
    }
    return out;
  }

  async projects(): Promise<TodoProject[]> {
    const p = await this.json<{ results?: { id: string; name: string }[] | null }>("projects?limit=100");
    return (p.results ?? []).map((x) => ({ id: x.id, name: x.name }));
  }

  async labelNames(): Promise<string[]> {
    const p = await this.json<{ results?: { name: string }[] | null }>("labels?limit=100");
    return (p.results ?? []).map((x) => x.name);
  }

  async close(taskId: string): Promise<void> {
    await this.pedir(`tasks/${taskId}/close`, "POST");
  }

  async reopen(taskId: string): Promise<void> {
    await this.pedir(`tasks/${taskId}/reopen`, "POST");
  }

  async sections(): Promise<TodoSection[]> {
    const out: TodoSection[] = [];
    let cursor: string | null | undefined;
    for (let i = 0; i < 5; i++) {
      const ruta = `sections?limit=200${cursor ? `&cursor=${codificar(cursor)}` : ""}`;
      const pagina = await this.json<{ results?: { id: string; name: string; project_id: string }[] | null; next_cursor?: string | null }>(ruta);
      out.push(...(pagina.results ?? []).map(aSeccion));
      cursor = pagina.next_cursor;
      if (!cursor) break;
    }
    return out;
  }

  async createSection(name: string, projectId: string): Promise<TodoSection> {
    return aSeccion(await this.json("sections", "POST", { name, project_id: projectId }));
  }

  async moveToSection(taskId: string, sectionId: string): Promise<void> {
    await this.pedir(`tasks/${taskId}/move`, "POST", { section_id: sectionId });
  }

  async moveToProjectRoot(taskId: string, projectId: string): Promise<void> {
    await this.pedir(`tasks/${taskId}/move`, "POST", { project_id: projectId });
  }

  async completedToday(hoy: Date): Promise<TodoTask[]> {
    const dia = GDate.formatDay(hoy, this.kit.zona);
    const p = await this.json<{ items?: BrutaTarea[] | null }>(
      `tasks/completed/by_completion_date?since=${dia}T00:00:00&until=${dia}T23:59:59`,
    );
    return (p.items ?? []).map((r) => aTarea(r, this.kit));
  }

  async update(taskId: string, c: CambiosTarea): Promise<TodoTask> {
    const cuerpo: Record<string, unknown> = { content: c.content, priority: c.priority };
    if (c.description !== undefined) cuerpo.description = c.description;
    if (c.labels !== undefined) cuerpo.labels = c.labels;
    if (c.due) Object.assign(cuerpo, this.campoFecha(c.due, c.hasTime));
    return aTarea(await this.json<BrutaTarea>(`tasks/${taskId}`, "POST", cuerpo), this.kit);
  }

  async delete(taskId: string): Promise<void> {
    const uuid = crypto.randomUUID().toUpperCase();
    const texto = await this.pedir("sync", "POST", { commands: [{ type: "item_delete", uuid, args: { id: taskId } }] });
    let estado: unknown;
    try { estado = (JSON.parse(texto) as { sync_status?: Record<string, unknown> } | null)?.sync_status?.[uuid]; } catch { return; }
    if (estado === undefined || estado === "ok") return;
    const detalle = estado && typeof estado === "object" && typeof (estado as { error?: unknown }).error === "string"
      ? (estado as { error: string }).error
      : JSON.stringify(estado);
    throw new Error(detalle);
  }

  private async comando(type: string, uuid: string, args: Record<string, unknown>, tempId?: string): Promise<Record<string, string>> {
    const v = await this.json<{ sync_status?: Record<string, unknown>; temp_id_mapping?: Record<string, string> } | null>(
      "sync", "POST", { commands: [{ type, uuid, ...(tempId ? { temp_id: tempId } : {}), args }] },
    );
    const estado = v?.sync_status?.[uuid];
    if (estado !== undefined && estado !== "ok") {
      const e = (estado ?? {}) as { http_code?: unknown; error?: unknown };
      throw new ErrorTodoist(typeof e.http_code === "number" ? e.http_code : 400, typeof e.error === "string" ? e.error : JSON.stringify(estado));
    }
    return v?.temp_id_mapping ?? {};
  }

  async tarea(id: string): Promise<{ tarea: TodoTask; completada: boolean }> {
    const bruta = await this.json<BrutaTarea & { checked?: unknown }>(`tasks/${encodeURIComponent(id)}`);
    return { tarea: aTarea(bruta, this.kit), completada: bruta.checked === true };
  }

  async crearSync(nt: TodoNewTask, uuid: string, tempId: string): Promise<TodoTask> {
    const args: Record<string, unknown> = { content: nt.content, priority: nt.priority };
    if (nt.description) args.description = nt.description;
    if (nt.projectId !== undefined) args.project_id = nt.projectId;
    if (nt.labels.length) args.labels = nt.labels;
    if (nt.due) {
      args.due = { date: nt.hasTime ? formatoIngenuo(new Date(Math.floor(nt.due.getTime() / 60_000) * 60_000), this.kit) : GDate.formatDay(nt.due, this.kit.zona) };
      if (nt.hasTime && nt.durationMin !== undefined && nt.durationMin > 0) args.duration = { amount: nt.durationMin, unit: "minute" };
    }
    const mapa = await this.comando("item_add", uuid, args, tempId);
    const id = mapa[tempId];
    if (!id) throw new Error("Respuesta de Todoist no válida: sin temp_id_mapping");
    return (await this.tarea(id)).tarea;
  }

  async cerrarSync(id: string, uuid: string): Promise<void> {
    await this.comando("item_close", uuid, { id });
  }

  async reabrirSync(id: string, uuid: string): Promise<void> {
    await this.comando("item_uncomplete", uuid, { id });
  }

  async borrarSync(id: string, uuid: string): Promise<void> {
    await this.comando("item_delete", uuid, { id });
  }
}

function aSeccion(r: { id: string; name: string; project_id: string }): TodoSection {
  if (typeof r?.id !== "string" || typeof r.name !== "string" || typeof r.project_id !== "string") {
    throw new Error("Respuesta de Todoist no válida: una sección llegó sin id, name o project_id");
  }
  return { id: r.id, name: r.name, projectId: r.project_id };
}

export function crearClienteTodoist(transporte: Transporte, kit: DateKit): ClienteTodoist {
  return new ClienteTodoist(transporte, kit);
}
