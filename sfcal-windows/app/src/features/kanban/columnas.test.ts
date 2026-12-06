import { afterEach, describe, expect, it } from "vitest";
import { fijarReloj } from "../app";
import { AHORA_EJEMPLO, fechasEjemplo } from "../app/pruebas";
import type { TodoProject, TodoSection, TodoTask } from "../modelo";
import { accionDeSoltar, chipDeFecha, columnaActual, columnasDelTablero, ID_BACKLOG, insigniaDeProyecto, nombreDeProyecto, ordenarTarjetas } from "./columnas";

afterEach(() => fijarReloj(null));

const kit = fechasEjemplo();
const tarea = (id: string, o: Partial<TodoTask> = {}): TodoTask => ({ id, content: id, description: "", labels: [], hasTime: false, priority: 1, pendingDone: false, ...o });
const sec = (id: string, name: string, projectId = "p1"): TodoSection => ({ id, name, projectId });

const SECCIONES = [sec("a", "📋 Por hacer", "p-casa"), sec("b", "🔥 Haciendo", "p-casa"), sec("c", "Por hacer", "p-trab"), sec("d", "💡 Ideas", "p-trab")];

describe("columnas (D-10.2 a D-10.6)", () => {
  it("orden fijo, con las dinámicas entre Haciendo y Hecho hoy", () => {
    const cols = columnasDelTablero(SECCIONES, [], []);
    expect(cols.map((c) => c.id)).toEqual([ID_BACKLOG, "por hacer", "haciendo", "ideas", "__done"]);
    expect(cols.map((c) => c.emoji)).toEqual(["📥", "📋", "🔥", "▫️", "✅"]);
    expect(cols.map((c) => c.titulo)).toEqual(["Backlog", "Por hacer", "Haciendo", "💡 Ideas", "Hecho hoy"]);
    expect(cols.map((c) => c.nombreSeccion)).toEqual([null, "Por hacer", "Haciendo", "💡 Ideas", null]);
    expect(cols[0]!.tope).toBe(15);
    expect(cols[2]!.wip).toBe(1);
    expect(cols[4]!.hecha).toBe(true);
  });

  it("agrupa por nombre canónico entre proyectos, y sin sección o con sección desconocida va a Backlog", () => {
    const ts = [tarea("t1", { sectionId: "a" }), tarea("t2", { sectionId: "c" }), tarea("t3"), tarea("t4", { sectionId: "zz" }), tarea("t5", { sectionId: "d" })];
    const cols = columnasDelTablero(SECCIONES, ts, []);
    const ids = (i: number) => cols[i]!.tareas.map((t) => t.id).sort();
    expect(ids(0)).toEqual(["t3", "t4"]);
    expect(ids(1)).toEqual(["t1", "t2"]);
    expect(ids(3)).toEqual(["t5"]);
  });

  it("D-10.5: una sección llamada Backlog es una columna distinta de la fija", () => {
    const cols = columnasDelTablero([sec("x", "Backlog")], [tarea("t1", { sectionId: "x" }), tarea("t2")], []);
    expect(cols.map((c) => c.id)).toEqual([ID_BACKLOG, "por hacer", "haciendo", "backlog", "__done"]);
    expect(cols[0]!.tareas.map((t) => t.id)).toEqual(["t2"]);
    expect(cols[3]!.tareas.map((t) => t.id)).toEqual(["t1"]);
  });

  it("las dinámicas se ordenan por el nombre mostrado y toman el de la primera sección con ese canon", () => {
    const cols = columnasDelTablero([sec("1", "Zeta"), sec("2", "Alfa"), sec("3", "ZETA 🚀")], [], []);
    expect(cols.slice(3, 5).map((c) => c.titulo)).toEqual(["Alfa", "Zeta"]);
  });

  it("D-10.6: prioridad descendente, luego fecha ascendente (sin fecha al final), estable; Hecho hoy no se ordena", () => {
    const d = (n: number) => kit.fecha(2026, 12, n, 9);
    const ts = [tarea("a", { priority: 2 }), tarea("b", { priority: 4, due: d(12) }), tarea("c", { priority: 4, due: d(10) }), tarea("d", { priority: 4 }), tarea("e", { priority: 2 })];
    expect(ordenarTarjetas(ts).map((t) => t.id)).toEqual(["c", "b", "d", "a", "e"]);
    const hechas = [tarea("h2", { priority: 1 }), tarea("h1", { priority: 4 })];
    expect(columnasDelTablero([], [], hechas).slice(-1)[0]!.tareas.map((t) => t.id)).toEqual(["h2", "h1"]);
  });
});

describe("insignia y nombre de proyecto (D-10.17)", () => {
  const ps: TodoProject[] = [{ id: "p1", name: "🏠 Casa" }, { id: "p2", name: "Trabajo" }, { id: "p3", name: "2027" }, { id: "p4", name: "👨‍👩‍👧 Familia" }];
  it("el primer carácter si no es letra ni número; si no, el buzón", () => {
    expect(insigniaDeProyecto(tarea("x", { projectId: "p1" }), ps)).toBe("🏠");
    expect(insigniaDeProyecto(tarea("x", { projectId: "p2" }), ps)).toBe("📥");
    expect(insigniaDeProyecto(tarea("x", { projectId: "p3" }), ps)).toBe("📥");
    expect(insigniaDeProyecto(tarea("x", { projectId: "p4" }), ps)).toBe("👨‍👩‍👧");
    expect(insigniaDeProyecto(tarea("x"), ps)).toBe("📥");
    expect(insigniaDeProyecto(tarea("x", { projectId: "no" }), ps)).toBe("📥");
  });
  it("nombre del proyecto o Inbox", () => {
    expect(nombreDeProyecto(tarea("x", { projectId: "p2" }), ps)).toBe("Trabajo");
    expect(nombreDeProyecto(tarea("x"), ps)).toBe("Inbox");
  });
});

describe("chip de fecha (D-10.18)", () => {
  it("venció, hora, hoy o d MMM", () => {
    const f = kit;
    const ahora = new Date(AHORA_EJEMPLO);
    const chip = (t: TodoTask) => chipDeFecha(t, f, ahora);
    expect(chip(tarea("x"))).toBeNull();
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 7), hasTime: false }))).toEqual({ texto: "venció", tono: "rojo" });
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 8, 7, 30), hasTime: true }))).toEqual({ texto: "venció", tono: "rojo" });
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 9, 6, 0), hasTime: true }))).toEqual({ texto: "06:00", tono: "hoy" });
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 9, 11, 0), hasTime: true }))).toEqual({ texto: "11:00", tono: "hoy" });
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 9), hasTime: false }))).toEqual({ texto: "hoy", tono: "hoy" });
    expect(chip(tarea("x", { due: kit.fecha(2026, 12, 20), hasTime: false }))).toEqual({ texto: f.dayMonth(kit.fecha(2026, 12, 20)), tono: "apagado" });
  });
});

describe("soltar (D-10.19 a D-10.21)", () => {
  const activas = [tarea("t1", { sectionId: "b", projectId: "p-casa" }), tarea("t2", { projectId: "p-casa" }), tarea("t3", { sectionId: "d", projectId: "p-trab" })];
  const hechas = [tarea("h1")];
  const cols = columnasDelTablero(SECCIONES, activas, hechas);
  const col = (id: string) => cols.find((c) => c.id === id)!;
  const soltar = (id: string, destino: string) => accionDeSoltar(id, col(destino), hechas, activas, SECCIONES);

  it("la columna actual sale del canon de la sección, o Backlog", () => {
    expect(columnaActual(activas[0]!, SECCIONES)).toBe("haciendo");
    expect(columnaActual(activas[1]!, SECCIONES)).toBe(ID_BACKLOG);
    expect(columnaActual(tarea("z", { sectionId: "no" }), SECCIONES)).toBe(ID_BACKLOG);
  });
  it("misma columna: se ignora", () => {
    expect(soltar("t1", "haciendo")).toBeNull();
    expect(soltar("t2", ID_BACKLOG)).toBeNull();
    expect(soltar("h1", "__done")).toBeNull();
  });
  it("a otra columna: mover con el nombre de la sección; a Backlog con null", () => {
    expect(soltar("t2", "haciendo")).toEqual({ tipo: "mover", tarea: activas[1], columna: "Haciendo" });
    expect(soltar("t1", ID_BACKLOG)).toEqual({ tipo: "mover", tarea: activas[0], columna: null });
    expect(soltar("t3", "por hacer")).toEqual({ tipo: "mover", tarea: activas[2], columna: "Por hacer" });
    expect(soltar("t2", "ideas")).toEqual({ tipo: "mover", tarea: activas[1], columna: "💡 Ideas" });
  });
  it("a Hecho hoy: completar", () => {
    expect(soltar("t1", "__done")).toEqual({ tipo: "completar", tarea: activas[0] });
  });
  it("desde Hecho hoy: reabrir en la columna destino (Backlog = null)", () => {
    expect(soltar("h1", "por hacer")).toEqual({ tipo: "reabrir", tarea: hechas[0], columna: "Por hacer" });
    expect(soltar("h1", ID_BACKLOG)).toEqual({ tipo: "reabrir", tarea: hechas[0], columna: null });
  });
  it("un id desconocido se ignora", () => {
    expect(soltar("nada", "haciendo")).toBeNull();
  });
});
