import { ahora } from "../app";
import type { PeticionTodoist, RespuestaTodoist, Transporte } from "../todoist";

type Bruta = Record<string, unknown> & { id: string };

export interface DatosTareas {
  projects: Bruta[];
  labels: { name: string }[];
  sections: Bruta[];
  tasks: Bruta[];
  doneToday: Bruta[];
}

export const SIN_TAREAS: DatosTareas = {
  projects: [{ id: "p-inbox", name: "Inbox" }], labels: [], sections: [], tasks: [], doneToday: [],
};

const responder = (estado: number, cuerpo: unknown): RespuestaTodoist => ({ estado, cuerpo: JSON.stringify(cuerpo) });
const nuevoId = () => `local-${crypto.randomUUID()}`;
const NO_EXISTE = { error_tag: "NOT_FOUND", error_code: 22, error: "Item not found", http_code: 404 };

function normalizar(d: Partial<DatosTareas> | null): DatosTareas {
  const lista = <T>(x: T[] | undefined, defecto: T[]) => (Array.isArray(x) ? x : defecto);
  return {
    projects: lista(d?.projects, SIN_TAREAS.projects), labels: lista(d?.labels, []), sections: lista(d?.sections, []),
    tasks: lista(d?.tasks, []), doneToday: lista(d?.doneToday, []),
  };
}

export function crearTodoistLocal(cargar: Promise<Partial<DatosTareas> | null>, guardar: (d: DatosTareas) => Promise<void>): Transporte {
  const listo = cargar.then(normalizar, () => normalizar(null));
  const aplicados = new Map<string, Record<string, string>>();

  const nueva = (c: Record<string, unknown>): Bruta => {
    const t: Bruta = { id: nuevoId(), content: "", description: "", labels: [], project_id: "p-inbox", section_id: null, due: null, priority: 1, duration: null };
    for (const k of ["content", "description", "labels", "priority", "project_id", "due", "duration"]) if (c[k] !== undefined) t[k] = c[k];
    if (typeof c.due_datetime === "string") t.due = { date: c.due_datetime };
    else if (typeof c.due_date === "string") t.due = { date: c.due_date };
    if (typeof c.duration === "number") t.duration = { amount: c.duration, unit: c.duration_unit ?? "minute" };
    return t;
  };
  const completar = (d: DatosTareas, t: Bruta) => {
    d.tasks = d.tasks.filter((x) => x.id !== t.id);
    d.doneToday.unshift({ ...t, completed_at: ahora().toISOString() });
  };
  const reabrir = (d: DatosTareas, t: Bruta) => {
    d.doneToday = d.doneToday.filter((x) => x.id !== t.id);
    const { completed_at: _, ...activa } = t;
    d.tasks.push(activa as Bruta);
  };

  function leer(d: DatosTareas, ruta: string): RespuestaTodoist {
    if (ruta === "tasks") return responder(200, { results: d.tasks, next_cursor: null });
    if (ruta === "projects") return responder(200, { results: d.projects, next_cursor: null });
    if (ruta === "labels") return responder(200, { results: d.labels, next_cursor: null });
    if (ruta === "sections") return responder(200, { results: d.sections, next_cursor: null });
    if (ruta === "tasks/completed/by_completion_date") return responder(200, { items: d.doneToday });
    const una = /^tasks\/([^/]+)$/.exec(ruta);
    if (una) {
      const id = decodeURIComponent(una[1]);
      const activa = d.tasks.find((t) => t.id === id);
      if (activa) return responder(200, { ...activa, checked: false });
      const hecha = d.doneToday.find((t) => t.id === id);
      if (hecha) return responder(200, { ...hecha, checked: true });
    }
    return responder(404, { error: "no existe" });
  }

  function sync(d: DatosTareas, comandos: Record<string, unknown>[]): RespuestaTodoist {
    const sync_status: Record<string, unknown> = {};
    const temp_id_mapping: Record<string, string> = {};
    for (const c of comandos) {
      const uuid = String(c.uuid);
      const args = (c.args ?? {}) as Record<string, unknown>;
      const previo = aplicados.get(uuid);
      if (previo) {
        sync_status[uuid] = "ok";
        Object.assign(temp_id_mapping, previo);
        continue;
      }
      let estado: unknown = "ok";
      let mapa: Record<string, string> = {};
      const activa = d.tasks.find((t) => t.id === args.id);
      if (c.type === "item_add") {
        if (typeof args.content !== "string") estado = { error_tag: "ARGUMENT_MISSING", error_code: 19, error: "Required argument is missing", http_code: 400 };
        else {
          const t = nueva(args);
          d.tasks.push(t);
          if (typeof c.temp_id === "string") mapa = { [c.temp_id]: t.id };
        }
      } else if (c.type === "item_delete") {
        if (!activa && !d.doneToday.some((t) => t.id === args.id)) estado = NO_EXISTE;
        d.tasks = d.tasks.filter((t) => t.id !== args.id);
        d.doneToday = d.doneToday.filter((t) => t.id !== args.id);
      } else if (c.type === "item_close") {
        if (activa) completar(d, activa);
        else estado = NO_EXISTE;
      } else if (c.type === "item_uncomplete") {
        const hecha = d.doneToday.find((t) => t.id === args.id);
        if (hecha) reabrir(d, hecha);
        else if (!activa) estado = NO_EXISTE;
      } else continue;
      sync_status[uuid] = estado;
      Object.assign(temp_id_mapping, mapa);
      if (estado === "ok") aplicados.set(uuid, mapa);
    }
    return responder(200, { sync_status, temp_id_mapping });
  }

  function escribir(d: DatosTareas, ruta: string, cuerpo: Record<string, unknown>): RespuestaTodoist {
    if (ruta === "tasks") {
      if (typeof cuerpo.content !== "string") return responder(400, { error: "content requerido" });
      const t = nueva(cuerpo);
      d.tasks.push(t);
      return responder(200, t);
    }
    if (ruta === "sections") {
      const s: Bruta = { id: nuevoId(), name: cuerpo.name, project_id: cuerpo.project_id };
      d.sections.push(s);
      return responder(200, s);
    }
    if (ruta === "sync") return sync(d, (cuerpo.commands as Record<string, unknown>[] | undefined) ?? []);
    const accion = /^tasks\/([^/]+)\/(close|reopen|move)$/.exec(ruta);
    if (accion) {
      const id = decodeURIComponent(accion[1]);
      if (accion[2] === "reopen") {
        const hecha = d.doneToday.find((t) => t.id === id);
        if (!hecha) return responder(404, { error: "tarea no encontrada" });
        reabrir(d, hecha);
        return responder(200, {});
      }
      const t = d.tasks.find((x) => x.id === id);
      if (!t) return responder(404, { error: "tarea no encontrada" });
      if (accion[2] === "close") completar(d, t);
      else if (cuerpo.section_id !== undefined) t.section_id = cuerpo.section_id;
      else if (cuerpo.project_id !== undefined) Object.assign(t, { project_id: cuerpo.project_id, section_id: null });
      else return responder(400, { error: "exactamente uno de section_id o project_id" });
      return responder(200, {});
    }
    const una = /^tasks\/([^/]+)$/.exec(ruta);
    if (una) {
      const t = d.tasks.find((x) => x.id === decodeURIComponent(una[1]));
      if (!t) return responder(404, { error: "tarea no encontrada" });
      for (const k of ["content", "description", "labels", "priority"]) if (cuerpo[k] !== undefined) t[k] = cuerpo[k];
      if (typeof cuerpo.due_datetime === "string") t.due = { date: cuerpo.due_datetime };
      else if (typeof cuerpo.due_date === "string") t.due = { date: cuerpo.due_date };
      return responder(200, t);
    }
    return responder(404, { error: "no existe" });
  }

  let cola: Promise<unknown> = Promise.resolve();
  return (p: PeticionTodoist) => {
    const r = cola.then(async () => {
      const d = await listo;
      const ruta = p.ruta.split("?")[0];
      if (p.metodo === "GET") return leer(d, ruta);
      const respuesta = escribir(d, ruta, (p.cuerpo ?? {}) as Record<string, unknown>);
      if (respuesta.estado === 200) await guardar(d).catch((e) => console.warn("[sfcal] no se pudieron guardar las tareas del taller:", e));
      return respuesta;
    });
    cola = r.catch(() => undefined);
    return r;
  };
}
