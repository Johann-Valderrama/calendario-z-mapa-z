import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { ahora } from "../app";
import { fechasEjemplo } from "../app/pruebas";
import { crearClienteTodoist, ErrorTodoist, type ClienteTodoist } from "./cliente";
import { crearServidorFalso, fixtureDeEjemplo, transporteHacia, type ServidorFalso } from "./pruebas";

const kit = fechasEjemplo();
let srv: ServidorFalso;
let cliente: ClienteTodoist;
let token: string;
let fixture: ReturnType<typeof fixtureDeEjemplo>["todoist"];

beforeEach(async () => {
  const f = fixtureDeEjemplo();
  fixture = f.todoist;
  token = f.token;
  srv = await crearServidorFalso({ fixture, token });
  cliente = crearClienteTodoist(transporteHacia(srv.base, token), kit);
});
afterEach(async () => {
  await srv.cerrar();
  fijarReloj(null);
});

const ultima = () => srv.peticiones[srv.peticiones.length - 1];

describe("lectura (D-1.4 a D-1.8, D-1.17, D-1.18)", () => {
  it("activeTasks: GET tasks?limit=200 con el token, y cada tarea decodificada (D-2.1, D-2.2, D-2.6)", async () => {
    const ts = await cliente.activeTasks();
    expect(srv.peticiones.map((p) => `${p.metodo} ${p.ruta}`)).toEqual(["GET tasks?limit=200"]);
    expect(ultima().autorizacion).toBe(`Bearer ${token}`);
    expect(ultima().contentType).toBeNull();
    expect(ts).toHaveLength(15);
    const t = (id: string) => ts.find((x) => x.id === id)!;
    expect(t("t01")).toMatchObject({ content: "Escribir el informe", hasTime: true, priority: 4, durationMin: 90, projectId: "p-casa", sectionId: "s-casa-haciendo", pendingDone: false });
    expect(t("t01").due!.getTime()).toBe(kit.fecha(2026, 12, 9, 9).getTime());
    expect(t("t05").due!.getTime()).toBe(kit.fecha(2026, 12, 10, 10).getTime());
    expect(t("t05").hasTime).toBe(true);
    expect(t("t03")).toMatchObject({ hasTime: false, priority: 2, labels: ["compras"] });
    expect(t("t03").due!.getTime()).toBe(kit.fecha(2026, 12, 9).getTime());
    expect(t("t06").due).toBeUndefined();
    expect(t("t06").hasTime).toBe(false);
    expect(t("t07").durationMin).toBe(24 * 60);
    expect(t("t10")).toMatchObject({ description: "Capítulos 1 a 3", priority: 1, durationMin: undefined, sectionId: undefined });
  });

  it("activeTasks pagina con cursor escapado, hasta 10 páginas de 200 (tope 2000)", async () => {
    await srv.cerrar();
    const muchas = Array.from({ length: 2500 }, (_, i) => ({ id: `m${i}`, content: `t${i}`, due: null }));
    srv = await crearServidorFalso({ fixture: { ...fixture, tasks: muchas }, token });
    cliente = crearClienteTodoist(transporteHacia(srv.base, token), kit);
    const ts = await cliente.activeTasks();
    expect(ts).toHaveLength(2000);
    expect(srv.peticiones).toHaveLength(10);
    expect(srv.peticiones[0].ruta).toBe("tasks?limit=200");
    expect(srv.peticiones[1].ruta).toBe("tasks?limit=200&cursor=bzoyMDA%3D");
    expect(ts[200].id).toBe("m200");
  });

  it("activeTasks se detiene cuando no hay next_cursor", async () => {
    await srv.cerrar();
    srv = await crearServidorFalso({ fixture: { ...fixture, tasks: Array.from({ length: 450 }, (_, i) => ({ id: `m${i}`, content: "x" })) }, token });
    cliente = crearClienteTodoist(transporteHacia(srv.base, token), kit);
    expect(await cliente.activeTasks()).toHaveLength(450);
    expect(srv.peticiones).toHaveLength(3);
  });

  it("projects: GET projects?limit=100, id y nombre, solo la primera página (D-1.5)", async () => {
    expect(await cliente.projects()).toEqual([{ id: "p-inbox", name: "Inbox" }, { id: "p-casa", name: "Casa" }, { id: "p-trabajo", name: "Trabajo" }]);
    expect(srv.peticiones.map((p) => p.ruta)).toEqual(["projects?limit=100"]);
  });

  it("labelNames: GET labels?limit=100, solo el nombre (D-1.6)", async () => {
    expect(await cliente.labelNames()).toEqual(["rapido", "llamada", "compras"]);
    expect(srv.peticiones.map((p) => p.ruta)).toEqual(["labels?limit=100"]);
  });

  it("sections: GET sections?limit=200 con id, name y project_id -> projectId (D-1.7, D-2.9)", async () => {
    const s = await cliente.sections();
    expect(s).toHaveLength(4);
    expect(s[0]).toEqual({ id: "s-casa-porhacer", name: "📋 Por hacer", projectId: "p-casa" });
    expect(srv.peticiones.map((p) => p.ruta)).toEqual(["sections?limit=200"]);
  });

  it("sections pagina hasta 5 páginas (tope 1000)", async () => {
    await srv.cerrar();
    const muchas = Array.from({ length: 1200 }, (_, i) => ({ id: `s${i}`, name: `n${i}`, project_id: "p" }));
    srv = await crearServidorFalso({ fixture: { ...fixture, sections: muchas }, token });
    cliente = crearClienteTodoist(transporteHacia(srv.base, token), kit);
    expect(await cliente.sections()).toHaveLength(1000);
    expect(srv.peticiones).toHaveLength(5);
    expect(srv.peticiones[1].ruta).toBe("sections?limit=200&cursor=bzoyMDA%3D");
  });

  it("completedToday: since/until del día local de `hoy`, respuesta { items } (D-1.8)", async () => {
    fijarReloj(new Date("2026-12-09T10:30:00-05:00"));
    const hechas = await cliente.completedToday(ahora());
    expect(srv.peticiones.map((p) => p.ruta)).toEqual(["tasks/completed/by_completion_date?since=2026-12-09T00:00:00&until=2026-12-09T23:59:59"]);
    expect(hechas.map((t) => t.content)).toEqual(["Responder correos", "Sacar la basura"]);
  });

  it("el día de completedToday es el LOCAL, no el UTC (tarde en la noche en Bogotá ya es el día siguiente en UTC)", async () => {
    await cliente.completedToday(new Date("2026-12-10T02:30:00Z"));
    expect(ultima().ruta).toContain("since=2026-12-09T00:00:00&until=2026-12-09T23:59:59");
  });
});

describe("escritura (D-1.9 a D-1.16)", () => {
  const nueva = { content: "Nueva", description: "", priority: 1, labels: [], hasTime: false };

  it("create sin fecha: solo content y priority", async () => {
    await cliente.create(nueva);
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "tasks", cuerpo: { content: "Nueva", priority: 1 }, contentType: "application/json" });
  });

  it("create con todo: description, project_id, labels y due_date (sin hora)", async () => {
    await cliente.create({ ...nueva, description: "d", projectId: "p-casa", labels: ["a", "b"], priority: 4, due: kit.fecha(2026, 12, 15), durationMin: 30 });
    expect(ultima().cuerpo).toEqual({ content: "Nueva", priority: 4, description: "d", project_id: "p-casa", labels: ["a", "b"], due_date: "2026-12-15" });
  });

  it("create con hora: due_datetime ingenuo local y duration + duration_unit solo si es mayor que 0", async () => {
    const due = kit.fecha(2026, 12, 15, 14, 5);
    await cliente.create({ ...nueva, due, hasTime: true, durationMin: 45 });
    expect(ultima().cuerpo).toEqual({ content: "Nueva", priority: 1, due_datetime: "2026-12-15T14:05:00", duration: 45, duration_unit: "minute" });
    await cliente.create({ ...nueva, due, hasTime: true, durationMin: 0 });
    expect(ultima().cuerpo).toEqual({ content: "Nueva", priority: 1, due_datetime: "2026-12-15T14:05:00" });
    await cliente.create({ ...nueva, due, hasTime: true });
    expect(ultima().cuerpo).not.toHaveProperty("duration");
  });

  it("M8b2-3: los segundos del reloj no viajan en due_datetime, ni al crear ni al actualizar", async () => {
    const due = kit.fecha(2026, 12, 15, 14, 5, 57);
    await cliente.create({ ...nueva, due, hasTime: true });
    expect(ultima().cuerpo.due_datetime).toBe("2026-12-15T14:05:00");
    await cliente.update("t09", { content: "x", priority: 1, due, hasTime: true });
    expect(ultima().cuerpo.due_datetime).toBe("2026-12-15T14:05:00");
  });

  it("create devuelve la tarea decodificada (la API v1 no guarda la duración, D-1.19)", async () => {
    const t = await cliente.create({ ...nueva, due: kit.fecha(2026, 12, 15, 14), hasTime: true, durationMin: 45, projectId: "p-casa" });
    expect(t).toMatchObject({ content: "Nueva", hasTime: true, projectId: "p-casa", durationMin: undefined });
    expect(t.id).toMatch(/^n\d+$/);
  });

  it("update: POST tasks/<id> con content y priority; description y labels solo si se pasan; sin duration (D-1.11, D-1.12)", async () => {
    await cliente.update("t02", { content: "X", priority: 2, hasTime: false });
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "tasks/t02", cuerpo: { content: "X", priority: 2 } });
    await cliente.update("t02", { content: "X", priority: 2, hasTime: true, due: kit.fecha(2026, 12, 9, 16), description: "", labels: [] });
    expect(ultima().cuerpo).toEqual({ content: "X", priority: 2, description: "", labels: [], due_datetime: "2026-12-09T16:00:00" });
    await cliente.update("t02", { content: "X", priority: 2, hasTime: false, due: kit.fecha(2026, 12, 12) });
    expect(ultima().cuerpo).toEqual({ content: "X", priority: 2, due_date: "2026-12-12" });
  });

  it("update devuelve la tarea con lo que respondió la API", async () => {
    const t = await cliente.update("t02", { content: "Llamar al contador YA", priority: 4, hasTime: false, due: kit.fecha(2026, 12, 12) });
    expect(t).toMatchObject({ id: "t02", content: "Llamar al contador YA", priority: 4, hasTime: false });
    expect(srv.datos.tasks.find((x) => x.id === "t02")!.content).toBe("Llamar al contador YA");
  });

  it("close y reopen: POST sin cuerpo y sin Content-Type (D-1.13)", async () => {
    await cliente.close("t01");
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "tasks/t01/close", cuerpo: undefined, contentType: null });
    expect(srv.datos.tasks.find((x) => x.id === "t01")).toBeUndefined();
    expect(srv.datos.doneToday[0].id).toBe("t01");
    await cliente.reopen("t01");
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "tasks/t01/reopen", cuerpo: undefined, contentType: null });
    expect(srv.datos.tasks.find((x) => x.id === "t01")).toBeDefined();
  });

  it("moveToSection manda exactamente section_id; moveToProjectRoot, exactamente project_id (D-1.14)", async () => {
    await cliente.moveToSection("t03", "s-casa-haciendo");
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "tasks/t03/move", cuerpo: { section_id: "s-casa-haciendo" } });
    expect(srv.datos.tasks.find((x) => x.id === "t03")!.section_id).toBe("s-casa-haciendo");
    await cliente.moveToProjectRoot("t03", "p-casa");
    expect(ultima().cuerpo).toEqual({ project_id: "p-casa" });
    expect(srv.datos.tasks.find((x) => x.id === "t03")!.section_id).toBeNull();
  });

  it("createSection: POST sections con name y project_id (D-1.15)", async () => {
    const s = await cliente.createSection("💡 Ideas", "p-casa");
    expect(ultima()).toMatchObject({ metodo: "POST", ruta: "sections", cuerpo: { name: "💡 Ideas", project_id: "p-casa" } });
    expect(s).toMatchObject({ name: "💡 Ideas", projectId: "p-casa" });
  });

  it("delete: POST sync con item_delete y un UUID nuevo (D-1.16)", async () => {
    await cliente.delete("t09");
    await cliente.delete("t10");
    const [a, b] = srv.peticiones;
    expect(a).toMatchObject({ metodo: "POST", ruta: "sync" });
    expect(a.cuerpo.commands).toHaveLength(1);
    expect(a.cuerpo.commands[0]).toMatchObject({ type: "item_delete", args: { id: "t09" } });
    expect(a.cuerpo.commands[0].uuid).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
    expect(b.cuerpo.commands[0].uuid).not.toBe(a.cuerpo.commands[0].uuid);
    expect(srv.datos.tasks.find((x) => x.id === "t09")).toBeUndefined();
  });

  it("M8b2-4: delete mira el sync_status del comando: una tarea que ya no existe rechaza aunque el HTTP sea 200", async () => {
    await cliente.delete("t09");
    await expect(cliente.delete("t09")).rejects.toThrow("Item not found");
    expect(srv.peticiones).toHaveLength(2);
  });
});

describe("errores (D-1.3)", () => {
  it("un código fuera de 200-299 lanza 'HTTP <código>: <primeros 200 caracteres>'", async () => {
    srv.rechazar(() => ({ estado: 403, cuerpo: "x".repeat(500) }));
    const e = await cliente.close("t01").catch((x) => x);
    expect(e).toBeInstanceOf(ErrorTodoist);
    expect(e.message).toBe(`HTTP 403: ${"x".repeat(200)}`);
    expect(e.codigo).toBe(403);
  });

  it("un 410 no se trata aparte; un 401 por token inválido tampoco", async () => {
    srv.rechazar(() => ({ estado: 410, cuerpo: "{}" }));
    await expect(cliente.activeTasks()).rejects.toThrow("HTTP 410: {}");
    srv.rechazar(null);
    const malo = crearClienteTodoist(transporteHacia(srv.base, "otro"), kit);
    await expect(malo.projects()).rejects.toThrow(/^HTTP 401: /);
  });

  it("servidor caído: rechaza con el error de red (no es HTTP)", async () => {
    await srv.cerrar();
    const e = await cliente.activeTasks().catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(ErrorTodoist);
  });

  it("una respuesta que no es JSON o con una tarea sin id da un error que lo dice", async () => {
    srv.rechazar(() => ({ estado: 200, cuerpo: "<html>" }));
    await expect(cliente.projects()).rejects.toThrow(/no es JSON/);
    srv.rechazar(() => ({ estado: 200, cuerpo: { results: [{ content: "sin id" }] } }));
    await expect(cliente.activeTasks()).rejects.toThrow(/sin id o sin content/);
  });
});
