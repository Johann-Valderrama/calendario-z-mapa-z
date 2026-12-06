import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fijarReloj } from "../app";
import type { TodoTask } from "../modelo";
import { activarTodoist, todoistDe } from "./index";
import { entornoTodoist, transporteHacia, type Entorno } from "./pruebas";

let e: Entorno;
beforeEach(async () => { e = await entornoTodoist(); });
afterEach(async () => { await e.srv.cerrar(); fijarReloj(null); });

const kit = () => e.app.fechas;
const ids = (ts: readonly TodoTask[]) => ts.map((t) => t.id);
const tarea = (id: string) => e.estado.allTasks.find((t) => t.id === id) ?? e.estado.tasks.find((t) => t.id === id)!;
const banner = () => e.app.tienda.banner;
const nueva = { content: "Nueva", description: "", priority: 1, labels: [], hasTime: false };
const rutas = () => e.srv.peticiones.map((p) => `${p.metodo} ${p.ruta}`);

describe("sync (D-3)", () => {
  it("D-3.1 a D-3.6: tasks, allTasks, proyectos, etiquetas, secciones y completadas de hoy", async () => {
    await e.estado.syncTodoist();
    expect(e.estado.error).toBeNull();
    expect(e.estado.projects.map((p) => p.id)).toEqual(["p-inbox", "p-casa", "p-trabajo"]);
    expect(e.estado.labels).toEqual(["rapido", "llamada", "compras"]);
    expect(e.estado.sections).toHaveLength(4);
    expect(e.estado.doneToday.map((t) => t.id)).toEqual(["d01", "d02"]);
    expect(ids(e.estado.allTasks)).toEqual(["t04", "t14", "t03", "t01", "t02", "t05", "t13", "t07", "t15", "t11", "t12", "t09", "t06", "t08", "t10"]);
    expect(ids(e.estado.tasks)).toEqual(["t04", "t14", "t03", "t01", "t02", "t05", "t13", "t07", "t15", "t11", "t12"]);
  });

  it("la ventana deja fuera lo anterior a hoy-90 y lo posterior a hoy+400", async () => {
    e.srv.datos.tasks.push(
      { id: "viejo", content: "viejo", due: { date: "2026-09-09" }, priority: 1 },
      { id: "justo", content: "justo", due: { date: "2026-09-10" }, priority: 1 },
      { id: "lejos", content: "lejos", due: { date: "2028-01-14" }, priority: 1 },
    );
    await e.estado.syncTodoist();
    expect(e.estado.tasks.map((t) => t.id)).toContain("justo");
    expect(e.estado.tasks.map((t) => t.id)).not.toContain("viejo");
    expect(e.estado.tasks.map((t) => t.id)).not.toContain("lejos");
    expect(e.estado.allTasks.map((t) => t.id)).toContain("viejo");
  });

  it("D-3.7: la duración local rellena la que falta y se podan las de ids que ya no están", async () => {
    await e.app.preferencias.cambiar({ taskDurations: { t03: 20, t01: 5, zzz: 99 } });
    await e.estado.syncTodoist();
    expect(e.estado.tasks.find((t) => t.id === "t03")!.durationMin).toBe(20);
    expect(e.estado.tasks.find((t) => t.id === "t01")!.durationMin).toBe(90);
    expect(e.app.preferencias.actual.taskDurations).toEqual({ t03: 20, t01: 5 });
  });

  it("D-3.3: proyectos y etiquetas solo si no hay proyectos o cada 30 vueltas; secciones y completadas, en cada sync", async () => {
    await e.estado.syncTodoist();
    await e.estado.vuelta(); await e.estado.vuelta();
    expect(e.cuantas("GET", "tasks?limit=200")).toBe(1);
    await e.estado.vuelta();
    expect(e.cuantas("GET", "tasks?limit=200")).toBe(2);
    expect(e.cuantas("GET", "projects?limit=100")).toBe(1);
    expect(e.cuantas("GET", "sections?limit=200")).toBe(2);
    expect(e.cuantas("GET", "tasks/completed/by_completion_date?since=2026-12-09T00:00:00&until=2026-12-09T23:59:59")).toBe(2);
    for (let i = 4; i <= 29; i++) await e.estado.vuelta();
    expect(e.cuantas("GET", "projects?limit=100")).toBe(1);
    await e.estado.vuelta();
    expect(e.cuantas("GET", "projects?limit=100")).toBe(2);
    expect(e.cuantas("GET", "labels?limit=100")).toBe(2);
    expect(e.cuantas("GET", "tasks?limit=200")).toBe(11);
  });

  it("D-3.3: si la lista de proyectos sigue vacía (falló), se vuelve a pedir en el siguiente sync", async () => {
    e.srv.rechazar((p) => (p.ruta.startsWith("projects") ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.syncTodoist();
    expect(e.estado.projects).toHaveLength(0);
    expect(e.estado.error).toBeNull();
    e.srv.rechazar(null);
    await e.estado.vuelta(); await e.estado.vuelta(); await e.estado.vuelta();
    expect(e.estado.projects).toHaveLength(3);
  });

  it("D-3.4: un error en secciones o completadas conserva lo anterior", async () => {
    await e.estado.syncTodoist();
    e.srv.rechazar((p) => (p.ruta.startsWith("sections") || p.ruta.startsWith("tasks/completed") ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.syncTodoist();
    expect(e.estado.sections).toHaveLength(4);
    expect(e.estado.doneToday).toHaveLength(2);
    expect(e.estado.error).toBeNull();
  });

  it("iniciar: un sync al arrancar y uno cada 3 vueltas; detenerlo lo para", async () => {
    const parar = e.estado.iniciar({ vueltaMs: 5 });
    await vi.waitFor(() => expect(e.cuantas("GET", "tasks?limit=200")).toBeGreaterThanOrEqual(3));
    parar();
    await new Promise((r) => setTimeout(r, 60));
    const n = e.cuantas("GET", "tasks?limit=200");
    await new Promise((r) => setTimeout(r, 60));
    expect(e.cuantas("GET", "tasks?limit=200")).toBe(n);
    expect(e.estado.tasks).toHaveLength(11);
  });

  it("D-3.8: si activeTasks falla, error con el mensaje y se conservan las últimas tareas; al volver, error = null", async () => {
    await e.estado.syncTodoist();
    const antes = ids(e.estado.tasks);
    e.srv.rechazar((p) => (p.ruta.startsWith("tasks?") ? { estado: 503, cuerpo: '{"error":"caído"}' } : null));
    await e.estado.syncTodoist();
    expect(e.estado.error).toBe('HTTP 503: {"error":"caído"}');
    expect(e.estado.hayError).toBe(true);
    expect(ids(e.estado.tasks)).toEqual(antes);
    expect(e.estado.allTasks).toHaveLength(15);
    e.srv.rechazar(null);
    await e.estado.syncTodoist();
    expect(e.estado.error).toBeNull();
    expect(e.estado.hayError).toBe(false);
  });

  it("servidor caído: error con el mensaje de red y se conservan las últimas tareas", async () => {
    await e.estado.syncTodoist();
    await e.srv.cerrar();
    await e.estado.syncTodoist();
    expect(e.estado.error).toBeTruthy();
    expect(e.estado.hayError).toBe(true);
    expect(e.estado.tasks).toHaveLength(11);
  });

  it("notifica a los suscriptores en cada sync y cuando cambia la visibilidad", async () => {
    const aviso = vi.fn();
    const quitar = e.estado.suscribir(aviso);
    await e.estado.syncTodoist();
    expect(aviso).toHaveBeenCalled();
    aviso.mockClear();
    await e.app.preferencias.cambiar({ todoistVisible: false });
    expect(aviso).toHaveBeenCalledTimes(1);
    quitar();
    await e.estado.syncTodoist();
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("un sync que llega mientras se completa una tarea no la devuelve a la lista (D-3.6)", async () => {
    await e.estado.syncTodoist();
    let liberar!: () => void;
    const retenida = new Promise<void>((ok) => { liberar = ok; });
    e.srv.retener((p) => (p.ruta === "tasks/t01/close" ? retenida : null));
    const completando = e.estado.completeTask(tarea("t01"));
    expect(tarea("t01").pendingDone).toBe(true);
    await e.estado.syncTodoist();
    expect(e.estado.tasks.find((x) => x.id === "t01")).toBeUndefined();
    expect(e.estado.allTasks.find((x) => x.id === "t01")).toBeDefined();
    liberar();
    await completando;
    expect(e.estado.doneToday[0].id).toBe("t01");
    expect(e.estado.tasks.find((x) => x.id === "t01")).toBeUndefined();
  });
});

describe("lectura para las vistas (D-3.10, D-3.11)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); });

  it("tasksOn separa con hora y sin hora del día", () => {
    const d9 = e.estado.tasksOn(kit().fecha(2026, 12, 9, 15));
    expect(ids(d9.conHora)).toEqual(["t01", "t02"]);
    expect(ids(d9.sinHora)).toEqual(["t03"]);
    expect(ids(e.estado.tasksOn(kit().fecha(2026, 12, 10)).conHora)).toEqual(["t05"]);
    expect(e.estado.tasksOn(kit().fecha(2026, 12, 14))).toEqual({ conHora: [], sinHora: [] });
  });

  it("un día termina a medianoche local", () => {
    e.srv.datos.tasks.push({ id: "tarde", content: "x", due: { date: "2026-12-09T23:59:59" }, priority: 1 });
    return e.estado.syncTodoist().then(() => {
      expect(ids(e.estado.tasksOn(kit().fecha(2026, 12, 9)).conHora)).toContain("tarde");
      expect(ids(e.estado.tasksOn(kit().fecha(2026, 12, 10)).conHora)).not.toContain("tarde");
    });
  });

  it("tasksDueToday cuenta las de hoy con y sin hora", () => {
    expect(e.estado.tasksDueToday()).toBe(3);
  });

  it("D-3.10 y D-3.11: con Todoist oculto tasksOn da ([], []) y tasksDueToday 0, pero hay un método sin filtro", async () => {
    await e.app.preferencias.cambiar({ todoistVisible: false });
    expect(e.estado.visible).toBe(false);
    expect(e.estado.tasksOn(kit().fecha(2026, 12, 9))).toEqual({ conHora: [], sinHora: [] });
    expect(e.estado.tasksDueToday()).toBe(0);
    expect(ids(e.estado.tasksOnSinFiltro(kit().fecha(2026, 12, 9)).conHora)).toEqual(["t01", "t02"]);
    expect(e.estado.tasks).toHaveLength(11);
  });

  it("D-3.12: ocultar Todoist no detiene el sync", async () => {
    await e.app.preferencias.cambiar({ todoistVisible: false });
    e.srv.datos.tasks.push({ id: "nueva", content: "x", due: { date: "2026-12-09" }, priority: 1 });
    await e.estado.syncTodoist();
    expect(ids(e.estado.tasks)).toContain("nueva");
  });
});

describe("crear (D-4.1 a D-4.5)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("optimista: aparece una tarea tmp- al instante, se reemplaza por la real, a tasks pero NO a allTasks", async () => {
    const due = kit().fecha(2026, 12, 15, 14);
    const p = e.estado.createTask({ ...nueva, content: "  Pagar  ", due, hasTime: true, priority: 2, durationMin: 40 });
    const tmp = e.estado.tasks.find((t) => t.id.startsWith("tmp-"));
    expect(tmp).toMatchObject({ content: "Pagar", hasTime: true, priority: 2, durationMin: 40 });
    await p;
    expect(e.estado.tasks.some((t) => t.id.startsWith("tmp-"))).toBe(false);
    const real = e.estado.tasks.find((t) => t.content === "Pagar")!;
    expect(real.id).toMatch(/^n\d+$/);
    expect(real.due!.getTime()).toBe(due.getTime());
    expect(real.durationMin).toBe(40);
    expect(e.app.preferencias.actual.taskDurations[real.id]).toBe(40);
    expect(e.estado.allTasks.some((t) => t.id === real.id)).toBe(false);
    expect(banner()).toBe('✓ "Pagar" creada en Todoist');
    expect(e.srv.peticiones[0].cuerpo).toEqual({ content: "Pagar", priority: 2, due_datetime: "2026-12-15T14:00:00", duration: 40, duration_unit: "minute" });
    const fechas = e.estado.tasks.map((t) => t.due!.getTime());
    expect(fechas).toEqual([...fechas].sort((a, b) => a - b));
  });

  it("la real no entra a tasks si su fecha cae fuera de la ventana, pero igual se crea", async () => {
    await e.estado.createTask({ ...nueva, content: "Lejana", due: kit().fecha(2030, 1, 1) });
    expect(e.estado.tasks.some((t) => t.content === "Lejana")).toBe(false);
    expect(banner()).toBe('✓ "Lejana" creada en Todoist');
    expect(e.cuantas("POST", "tasks")).toBe(1);
  });

  it("sin título tras recortar espacios no hace nada; un salto de línea NO se recorta (D-4.1)", async () => {
    await e.estado.createTask({ ...nueva, content: "  \t " });
    expect(e.srv.peticiones).toHaveLength(0);
    expect(banner()).toBeNull();
    await e.estado.createTask({ ...nueva, content: "\n" });
    expect(e.cuantas("POST", "tasks")).toBe(1);
  });

  it("D-4.4: si Todoist rechaza, quita la temporal y avisa", async () => {
    e.srv.rechazar((p) => (p.metodo === "POST" && p.ruta === "tasks" ? { estado: 422, cuerpo: '{"error":"no"}' } : null));
    const antes = ids(e.estado.tasks);
    await e.estado.createTask({ ...nueva, content: "Falla", due: kit().fecha(2026, 12, 15) });
    expect(ids(e.estado.tasks)).toEqual(antes);
    expect(banner()).toBe('Todoist rechazó crear "Falla": HTTP 422: {"error":"no"}');
  });

  it("sin red también revierte", async () => {
    await e.srv.cerrar();
    const antes = ids(e.estado.tasks);
    await e.estado.createTask({ ...nueva, content: "Sin red", due: kit().fecha(2026, 12, 15) });
    expect(ids(e.estado.tasks)).toEqual(antes);
    expect(banner()).toMatch(/^Todoist rechazó crear "Sin red": .+/);
  });
});

describe("editar (D-4.6 a D-4.8)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("optimista en tasks y allTasks, reordena, y confirma con la respuesta de la API", async () => {
    const t = tarea("t02");
    const p = e.estado.updateTask(t, { content: "Llamar YA", priority: 4, due: kit().fecha(2026, 12, 12), hasTime: false });
    expect(tarea("t02")).toMatchObject({ content: "Llamar YA", priority: 4, hasTime: false, durationMin: undefined });
    expect(e.estado.tasks.find((x) => x.id === "t02")!.content).toBe("Llamar YA");
    expect(e.estado.tasks.indexOf(e.estado.tasks.find((x) => x.id === "t02")!)).toBeGreaterThan(e.estado.tasks.findIndex((x) => x.id === "t05"));
    await p;
    expect(e.srv.peticiones[0]).toMatchObject({ ruta: "tasks/t02", cuerpo: { content: "Llamar YA", priority: 4, due_date: "2026-12-12" } });
    expect(banner()).toBe('✓ "Llamar YA" actualizada en Todoist');
    expect(e.srv.datos.tasks.find((x) => x.id === "t02")!.content).toBe("Llamar YA");
  });

  it("la duración local se guarda con hora y se borra sin hora; la respuesta la conserva si la API no la trae", async () => {
    await e.estado.updateTask(tarea("t03"), { content: "Comprar regalo de Ana", priority: 2, due: kit().fecha(2026, 12, 9, 16), hasTime: true, durationMin: 25 });
    expect(e.app.preferencias.actual.taskDurations.t03).toBe(25);
    expect(tarea("t03")).toMatchObject({ hasTime: true, durationMin: 25 });
    await e.estado.updateTask(tarea("t03"), { content: "Comprar regalo de Ana", priority: 2, due: kit().fecha(2026, 12, 9), hasTime: false, durationMin: 25 });
    expect(e.app.preferencias.actual.taskDurations.t03).toBeUndefined();
  });

  it("D-4.12: description y labels se mandan solo si se pasan", async () => {
    await e.estado.updateTask(tarea("t03"), { content: "x", priority: 1, hasTime: false, description: "nota", labels: ["a"] });
    expect(e.srv.peticiones[0].cuerpo).toEqual({ content: "x", priority: 1, description: "nota", labels: ["a"] });
    expect(tarea("t03")).toMatchObject({ description: "nota", labels: ["a"] });
  });

  it("D-4.8: si Todoist rechaza, restaura el original en las dos listas y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "tasks/t02" ? { estado: 422, cuerpo: '{"e":1}' } : null));
    const original = tarea("t02");
    const antes = ids(e.estado.tasks);
    await e.estado.updateTask(original, { content: "Otro", priority: 4, due: kit().fecha(2026, 12, 20), hasTime: false });
    expect(tarea("t02")).toEqual(original);
    expect(e.estado.tasks.find((t) => t.id === "t02")).toEqual(original);
    expect(ids(e.estado.tasks)).toEqual(antes);
    expect(banner()).toBe('Todoist rechazó el cambio en "Otro": HTTP 422: {"e":1}');
  });

  it("no actúa si la tarea se está completando", async () => {
    await e.estado.updateTask({ ...tarea("t02"), pendingDone: true }, { content: "x", priority: 1, hasTime: false });
    expect(e.srv.peticiones).toHaveLength(0);
  });
});

describe("borrar (D-4.9, D-4.10)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("la quita de las dos listas al instante y avisa", async () => {
    const p = e.estado.deleteTask(tarea("t01"));
    expect(e.estado.tasks.some((t) => t.id === "t01")).toBe(false);
    expect(e.estado.allTasks.some((t) => t.id === "t01")).toBe(false);
    await p;
    expect(e.srv.peticiones[0]).toMatchObject({ metodo: "POST", ruta: "sync" });
    expect(banner()).toBe('"Escribir el informe" eliminada de Todoist');
  });

  it("D-4.10: si falla, vuelve solo a tasks (no a allTasks) y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "sync" ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.deleteTask(tarea("t01"));
    expect(e.estado.tasks.some((t) => t.id === "t01")).toBe(true);
    expect(e.estado.allTasks.some((t) => t.id === "t01")).toBe(false);
    expect(banner()).toBe('Todoist rechazó eliminar "Escribir el informe": HTTP 500: {}');
  });

  it("M8b2-4: un 200 con el comando fallido en sync_status también es rechazo, con el mismo rollback", async () => {
    e.srv.datos.tasks = e.srv.datos.tasks.filter((t) => t.id !== "t01");
    await e.estado.deleteTask(tarea("t01"));
    expect(e.estado.tasks.some((t) => t.id === "t01")).toBe(true);
    expect(banner()).toBe('Todoist rechazó eliminar "Escribir el informe": Item not found');
  });
});

describe("completar (D-4.11 a D-4.13)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("marca pendingDone al instante, y al confirmar la quita y la pone al inicio de doneToday", async () => {
    const t = tarea("t02");
    const p = e.estado.completeTask(t);
    expect(tarea("t02").pendingDone).toBe(true);
    expect(e.estado.tasks.find((x) => x.id === "t02")!.pendingDone).toBe(true);
    await p;
    expect(e.estado.tasks.some((x) => x.id === "t02")).toBe(false);
    expect(e.estado.allTasks.some((x) => x.id === "t02")).toBe(false);
    expect(e.estado.doneToday[0].id).toBe("t02");
    expect(e.estado.doneToday).toHaveLength(3);
    expect(banner()).toBe('✓ "Llamar al contador" completada en Todoist');
    expect(rutas()).toEqual(["POST tasks/t02/close"]);
  });

  it("también una tarea sin fecha, que solo vive en allTasks", async () => {
    expect(e.estado.tasks.some((t) => t.id === "t09")).toBe(false);
    const p = e.estado.completeTask(tarea("t09"));
    expect(tarea("t09").pendingDone).toBe(true);
    await p;
    expect(e.estado.allTasks.some((t) => t.id === "t09")).toBe(false);
    expect(e.estado.doneToday[0].id).toBe("t09");
  });

  it("D-4.13: si falla, pendingDone vuelve a false y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "tasks/t02/close" ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.completeTask(tarea("t02"));
    expect(tarea("t02").pendingDone).toBe(false);
    expect(e.estado.tasks.find((x) => x.id === "t02")!.pendingDone).toBe(false);
    expect(e.estado.doneToday).toHaveLength(2);
    expect(banner()).toBe('Todoist rechazó completar "Llamar al contador": HTTP 500: {}');
  });

  it("una tarea ya pendiente no se completa dos veces", async () => {
    const p = e.estado.completeTask(tarea("t02"));
    await e.estado.completeTask(tarea("t02"));
    await p;
    expect(e.cuantas("POST", "tasks/t02/close")).toBe(1);
  });
});

describe("mover (D-4.14 a D-4.17)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("a una columna con sección del mismo nombre canónico en el MISMO proyecto: optimista y move por section_id", async () => {
    const p = e.estado.moveTask(tarea("t03"), "Haciendo");
    expect(tarea("t03").sectionId).toBe("s-casa-haciendo");
    expect(e.estado.tasks.find((t) => t.id === "t03")!.sectionId).toBe("s-casa-haciendo");
    await p;
    expect(rutas()).toEqual(["POST tasks/t03/move"]);
    expect(e.srv.peticiones[0].cuerpo).toEqual({ section_id: "s-casa-haciendo" });
  });

  it("si la sección no existe en el proyecto de la tarea, la crea (no optimista) y luego mueve", async () => {
    const p = e.estado.moveTask(tarea("t05"), "Haciendo");
    expect(tarea("t05").sectionId).toBe("s-trab-porhacer");
    await p;
    expect(rutas()).toEqual(["POST sections", "POST tasks/t05/move"]);
    expect(e.srv.peticiones[0].cuerpo).toEqual({ name: "Haciendo", project_id: "p-trabajo" });
    const nueva = e.estado.sections.find((s) => s.name === "Haciendo" && s.projectId === "p-trabajo")!;
    expect(nueva).toBeTruthy();
    expect(tarea("t05").sectionId).toBe(nueva.id);
    expect(e.srv.peticiones[1].cuerpo).toEqual({ section_id: nueva.id });
  });

  it("a Backlog (null): sectionId vacío y move por project_id", async () => {
    const p = e.estado.moveTask(tarea("t01"), null);
    expect(tarea("t01").sectionId).toBeUndefined();
    await p;
    expect(e.srv.peticiones[0]).toMatchObject({ ruta: "tasks/t01/move", cuerpo: { project_id: "p-casa" } });
  });

  it("a Backlog sin projectId, o a columna inexistente sin projectId: no hace nada", async () => {
    const sinProyecto = { ...tarea("t01"), projectId: undefined };
    await e.estado.moveTask(sinProyecto, null);
    await e.estado.moveTask(sinProyecto, "Lo que sea");
    expect(e.srv.peticiones).toHaveLength(0);
  });

  it("D-4.17: si Todoist rechaza el move, restaura la sección original y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "tasks/t03/move" ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.moveTask(tarea("t03"), "Haciendo");
    expect(tarea("t03").sectionId).toBe("s-casa-porhacer");
    expect(banner()).toBe('Todoist rechazó mover "Comprar regalo de Ana": HTTP 500: {}');
  });

  it("si falla crear la sección, no queda ningún cambio y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "sections" ? { estado: 400, cuerpo: "{}" } : null));
    await e.estado.moveTask(tarea("t05"), "Haciendo");
    expect(tarea("t05").sectionId).toBe("s-trab-porhacer");
    expect(e.estado.sections).toHaveLength(4);
    expect(banner()).toMatch(/^Todoist rechazó mover "Preparar demo": HTTP 400/);
  });

  it("no mueve una tarea que se está completando", async () => {
    await e.estado.moveTask({ ...tarea("t03"), pendingDone: true }, "Haciendo");
    expect(e.srv.peticiones).toHaveLength(0);
  });
});

describe("reabrir (D-4.18, D-4.19)", () => {
  beforeEach(async () => { await e.estado.syncTodoist(); e.srv.peticiones.length = 0; });

  it("la saca de doneToday, la reabre, la mueve a la columna y sincroniza", async () => {
    const hecha = e.estado.doneToday.find((t) => t.id === "d01")!;
    const p = e.estado.reopenTask(hecha, "Por hacer");
    expect(e.estado.doneToday.some((t) => t.id === "d01")).toBe(false);
    expect(e.estado.allTasks.some((t) => t.id === "d01")).toBe(true);
    await p;
    const r = rutas();
    expect(r.slice(0, 2)).toEqual(["POST tasks/d01/reopen", "POST tasks/d01/move"]);
    expect(r).toContain("GET tasks?limit=200");
    expect(e.srv.peticiones[1].cuerpo).toEqual({ section_id: "s-trab-porhacer" });
    expect(e.estado.allTasks.find((t) => t.id === "d01")).toMatchObject({ sectionId: "s-trab-porhacer", pendingDone: false });
    expect(e.estado.doneToday.map((t) => t.id)).toEqual(["d02"]);
    expect(banner()).toBe('↩︎ "Responder correos" reabierta');
  });

  it("sin columna va al Backlog (raíz del proyecto)", async () => {
    await e.estado.reopenTask(e.estado.doneToday.find((t) => t.id === "d02")!, null);
    expect(e.srv.peticiones[1]).toMatchObject({ ruta: "tasks/d02/move", cuerpo: { project_id: "p-casa" } });
  });

  it("D-4.19: si falla reabrir, la quita de allTasks, la devuelve al inicio de doneToday y avisa", async () => {
    e.srv.rechazar((p) => (p.ruta === "tasks/d02/reopen" ? { estado: 500, cuerpo: "{}" } : null));
    await e.estado.reopenTask(e.estado.doneToday.find((t) => t.id === "d02")!, null);
    expect(e.estado.allTasks.some((t) => t.id === "d02")).toBe(false);
    expect(e.estado.doneToday.map((t) => t.id)).toEqual(["d02", "d01"]);
    expect(banner()).toBe('Todoist rechazó reabrir "Sacar la basura": HTTP 500: {}');
  });
});

describe("espejo (D-3.9, D-5.18: lo conecta 3i)", () => {
  it("se llama tras cada sync correcto y tras crear, editar y borrar; no tras completar ni mover", async () => {
    const espejo = vi.fn();
    e.estado.ponerEspejo(espejo);
    await e.estado.syncTodoist();
    expect(espejo).toHaveBeenCalledTimes(1);
    expect(espejo.mock.calls[0][0].tasks).toHaveLength(11);
    expect(espejo.mock.calls[0][0].from.getTime()).toBe(e.app.tienda.windowFrom.getTime());
    await e.estado.createTask({ ...nueva, content: "A", due: kit().fecha(2026, 12, 15) });
    await e.estado.updateTask(tarea("t03"), { content: "B", priority: 1, hasTime: false });
    await e.estado.deleteTask(tarea("t01"));
    expect(espejo).toHaveBeenCalledTimes(4);
    await e.estado.completeTask(tarea("t02"));
    await e.estado.moveTask(tarea("t05"), null);
    expect(espejo).toHaveBeenCalledTimes(4);
    e.srv.rechazar(() => ({ estado: 500, cuerpo: "{}" }));
    await e.estado.syncTodoist();
    expect(espejo).toHaveBeenCalledTimes(4);
  });

  it("si el espejo falla, el sync sigue bien", async () => {
    e.estado.ponerEspejo(() => { throw new Error("google caído"); });
    await e.estado.syncTodoist();
    expect(e.estado.error).toBeNull();
    expect(e.estado.tasks).toHaveLength(11);
  });
});

describe("sin token (D-1.1)", () => {
  it("el estado queda vacío y no sale ninguna petición", async () => {
    const sin = await entornoTodoist({ disponible: false });
    expect(sin.estado.disponible).toBe(false);
    await sin.estado.syncTodoist();
    await sin.estado.createTask({ ...nueva, content: "x" });
    await sin.estado.completeTask({ id: "x", content: "x", description: "", labels: [], hasTime: false, priority: 1, pendingDone: false });
    sin.estado.iniciar()();
    expect(sin.srv.peticiones).toHaveLength(0);
    expect(sin.estado.tasks).toHaveLength(0);
    await sin.srv.cerrar();
  });
});

describe("activarTodoist (conexión con la app)", () => {
  it("expone el estado por todoistDe y atiende completar-tarea de la ranura", async () => {
    expect(todoistDe(e.app)).toBeNull();
    const estado = activarTodoist(e.app, { transporte: transporteHacia(e.srv.base, e.token) });
    expect(todoistDe(e.app)).toBe(estado);
    expect(estado.disponible).toBe(true);
    await estado.syncTodoist();
    const t = estado.tasks.find((x) => x.id === "t02")!;
    expect(e.app.ranuras.interactuar("completar-tarea", { tarea: t })).toBe(true);
    await vi.waitFor(() => expect(estado.doneToday[0]?.id).toBe("t02"));
    expect(e.cuantas("POST", "tasks/t02/close")).toBe(1);
  });

  it("no arranca el ciclo hasta montar (alMontar)", async () => {
    activarTodoist(e.app, { transporte: transporteHacia(e.srv.base, e.token) });
    await new Promise((r) => setTimeout(r, 30));
    expect(e.srv.peticiones).toHaveLength(0);
  });
});
