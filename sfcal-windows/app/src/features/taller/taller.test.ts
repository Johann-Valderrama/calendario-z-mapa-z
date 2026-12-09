import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { atender, type Respuesta } from "../api-local";
import { fijarReloj, type App } from "../app";
import { almacenMemoria, appDePrueba } from "../app/pruebas";
import type { EstadoTodoist } from "../todoist";
import { activarTaller, type DatosTareas } from ".";

afterEach(() => fijarReloj(null));

function tareasDeEjemplo(): DatosTareas {
  const dir = mkdtempSync(join(tmpdir(), "sfcal-taller-"));
  try {
    execFileSync(process.execPath, [resolve(__dirname, "../../../../datos-ejemplo/generar-fixture.mjs"), dir, "--taller"], { stdio: "ignore" });
    return JSON.parse(readFileSync(join(dir, "todoist-fixture.json"), "utf8")) as DatosTareas;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface Taller {
  app: App;
  todoist: EstadoTodoist;
  guardadas: DatosTareas[];
  almacen: ReturnType<typeof almacenMemoria>;
}

async function taller(datos: DatosTareas | null = tareasDeEjemplo()): Promise<Taller> {
  const almacen = almacenMemoria();
  const app = await appDePrueba(almacen);
  const guardadas: DatosTareas[] = [];
  const todoist = activarTaller(app, {
    leer: async () => datos,
    guardar: async (d) => void guardadas.push(JSON.parse(JSON.stringify(d)) as DatosTareas),
  });
  await todoist.syncTodoist();
  return { app, todoist, guardadas, almacen };
}

let n = 0;
const llamar = (t: Taller, h: string, args: Record<string, unknown>, ctx: Record<string, unknown> = {}): Promise<Respuesta> =>
  atender({ app: t.app, todoist: t.todoist }, h, args, { cliente: "mcp", semilla: String(++n).padEnd(64, "c"), ...ctx });

async function ok(t: Taller, h: string, args: Record<string, unknown>, ctx: Record<string, unknown> = {}) {
  const r = await llamar(t, h, args, ctx);
  if (!("ok" in r)) throw new Error(`esperaba ok y llegó ${JSON.stringify(r.error)}`);
  return r.ok as Record<string, any>;
}

async function borrar(t: Taller, tipo: string, id: string) {
  const paso1 = await ok(t, "sfcal_borrar", { tipo, id }, { paso: 1 });
  return ok(t, "sfcal_borrar", { tipo, id }, { version_vista: paso1._borrar.version });
}

const PERSONAL = "personal@ejemplo.test";
const ultima = <T>(xs: T[]): T => xs[xs.length - 1];

describe("versión de taller: sin cuentas, todo queda definitivo en el equipo", () => {
  it("crear la cita a las 11:00 y moverla a las 10:00 (el fallo del ensayo del 8-dic)", async () => {
    const t = await taller();
    const creada = await ok(t, "sfcal_crear_evento", {
      titulo: "Cita con el dentista", inicio: "2026-12-10T11:00:00-05:00", fin: "2026-12-10T11:45:00-05:00", calendario: PERSONAL,
    });
    expect(creada.resultado).toBe("confirmado");
    expect(creada.evento.pendiente).toBe(false);
    expect(creada.evento.id).not.toMatch(/^tmp-/);
    const movida = await ok(t, "sfcal_cambiar", { tipo: "evento", id: creada.evento.id, inicio: "2026-12-10T10:00:00-05:00" });
    expect(movida.resultado).toBe("confirmado");
    expect(movida.evento).toMatchObject({ inicio: "2026-12-10T10:00:00-05:00", fin: "2026-12-10T10:45:00-05:00", pendiente: false });
    const ev = t.app.tienda.event(creada.evento.id);
    expect(ev?.pending).toBe(false);
    const guardado = ultima(t.almacen.guardadas);
    expect(Object.values(guardado?.events ?? {}).flat().find((e) => e.id === creada.evento.id)?.start.toISOString()).toBe("2026-12-10T15:00:00.000Z");
  });

  it("los 4 eventos de la hoja, editar y borrar uno", async () => {
    const t = await taller();
    const ids: string[] = [];
    for (const [titulo, ini, fin] of [
      ["Llamada con el equipo", "09:00", "09:30"], ["Cita con el dentista", "11:00", "11:45"],
      ["Foco: escribir la propuesta", "13:30", "15:00"], ["Entregar el informe", "15:30", "15:50"],
    ]) {
      const r = await ok(t, "sfcal_crear_evento", { titulo, inicio: `2026-12-10T${ini}:00-05:00`, fin: `2026-12-10T${fin}:00-05:00` });
      expect(r.evento.pendiente).toBe(false);
      ids.push(r.evento.id);
    }
    const editada = await ok(t, "sfcal_cambiar", { tipo: "evento", id: ids[3], titulo: "Entregar el informe final", notas: "Con anexos" });
    expect(editada.evento.titulo).toBe("Entregar el informe final");
    expect((await borrar(t, "evento", ids[0])).resultado).toBe("confirmado");
    const dia = await ok(t, "sfcal_listar", { desde: "2026-12-10", hasta: "2026-12-10", incluir: "eventos" });
    const titulos = (dia.items as { titulo: string; pendiente: boolean }[]);
    expect(titulos.some((e) => e.titulo === "Llamada con el equipo")).toBe(false);
    expect(titulos.filter((e) => ["Cita con el dentista", "Foco: escribir la propuesta", "Entregar el informe final"].includes(e.titulo))).toHaveLength(3);
    expect(titulos.every((e) => e.pendiente === false)).toBe(true);
  });

  it("crear, completar y borrar una tarea sin cuenta de Todoist, y se guarda en el equipo", async () => {
    const t = await taller();
    expect(t.todoist.disponible).toBe(true);
    const creada = await ok(t, "sfcal_crear_tarea", { titulo: "Ordenar los cables del escritorio", fecha: "2026-12-10" });
    expect(creada.resultado).toBe("confirmado");
    expect(creada.tarea).toMatchObject({ titulo: "Ordenar los cables del escritorio", pendiente: false, fecha: "2026-12-10" });
    expect(ultima(t.guardadas).tasks.some((x) => x.id === creada.tarea.id)).toBe(true);
    expect((await ok(t, "sfcal_cambiar", { tipo: "tarea", id: creada.tarea.id, completada: true })).resultado).toBe("confirmado");
    expect(ultima(t.guardadas).doneToday.some((x) => x.id === creada.tarea.id)).toBe(true);
    expect((await ok(t, "sfcal_cambiar", { tipo: "tarea", id: creada.tarea.id, completada: false })).resultado).toBe("confirmado");
    expect((await borrar(t, "tarea", creada.tarea.id)).resultado).toBe("confirmado");
    const final = ultima(t.guardadas);
    expect([...final.tasks, ...final.doneToday].some((x) => x.id === creada.tarea.id)).toBe(false);
    await t.todoist.syncTodoist();
    expect(t.todoist.allTasks.some((x) => x.id === creada.tarea.id)).toBe(false);
  });

  it("sin tareas guardadas ni de ejemplo arranca vacío y deja crear", async () => {
    const t = await taller(null);
    expect(t.todoist.allTasks).toHaveLength(0);
    expect((await ok(t, "sfcal_crear_tarea", { titulo: "Primera" })).tarea.pendiente).toBe(false);
  });

  it("los datos de ejemplo del taller no traen el Dentista de las 9:30 ni eventos pendientes", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sfcal-taller-"));
    try {
      execFileSync(process.execPath, [resolve(__dirname, "../../../../datos-ejemplo/generar-fixture.mjs"), dir, "--taller"], { stdio: "ignore" });
      const estado = JSON.parse(readFileSync(join(dir, "cache", "state.json"), "utf8")) as { events: Record<string, { summary: string; pending: boolean }[]> };
      const eventos = Object.values(estado.events).flat();
      expect(eventos.some((e) => e.summary === "Dentista")).toBe(false);
      expect(eventos.some((e) => e.pending)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
