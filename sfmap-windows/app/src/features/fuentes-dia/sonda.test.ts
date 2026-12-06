import { describe, expect, test } from "vitest";
import { crearDateKit, habitosTodos } from "../dia";
import { sondaDia } from "./sonda";
import type { ArchivoSfcal, CalendarioCrudo, Servicio, TareasCrudas } from "./tipos";

const kit = crearDateKit("America/Bogota");
const ahora = () => kit.fecha(2026, 12, 9, 10, 30);

const ausente = (n: string): ArchivoSfcal => ({ ruta: `%APPDATA%\\calendario-z\\${n}`, estado: "ausente", texto: null, mtimeMs: null });

function servicio(parcial: Partial<Servicio> = {}): Servicio {
  return {
    calendario: parcial.calendario ?? (async () => ({ valor: null, calendarios: [], fallo: "sin token de Calendario Z en %APPDATA%\\calendario-z" })),
    tareas: parcial.tareas ?? (async () => ({ valor: null, proyectos: {}, secciones: {}, fallo: "sin TODOIST_API_TOKEN" })),
    completadas: async () => ({ valor: null, fallo: "sin token" }),
    cerrarTarea: async () => null,
    archivo: parcial.archivo ?? (async (n) => ausente(n === "habitos" ? "habitos.json" : "filtro-tareas.json")),
    cuentas: parcial.cuentas ?? (async () => ({ cuentas: [], ocultos: 0 })),
  };
}

describe("sonda del dia", () => {
  test("sin ninguna fuente imprime las tres secciones con su SIN DATO y no revienta", async () => {
    const l = await sondaDia(servicio(), kit, ahora);
    expect(l[0]).toBe("── ventana pedida: 2026-11-29 → 2027-01-18");
    expect(l).toContain("── CALENDARIO (Google directo, tokens de Calendario Z)");
    expect(l).toContain("   SIN DATO: sin token de Calendario Z en %APPDATA%\\calendario-z");
    expect(l).toContain("── MONK MODE (derivado del núcleo compartido con Calendario Z)");
    expect(l).toContain("   día 90 de 90");
    expect(l.some((x) => x.startsWith("   hábitos SIN DATO: "))).toBe(true);
    expect(l).toContain("── TAREAS (Todoist API v1)");
    expect(l[l.length - 1]).toBe("   SIN DATO: sin TODOIST_API_TOKEN");
  });

  test("con datos cuenta los eventos de hoy, los hábitos hechos y las tareas vencidas y de hoy", async () => {
    const calendario = async (): Promise<CalendarioCrudo> => ({
      valor: [
        { calendarioId: "c1", cuenta: "personal", evento: { id: "a", summary: "Reunión", start: { dateTime: "2026-12-09T15:00:00Z" }, end: { dateTime: "2026-12-09T16:00:00Z" } } },
        { calendarioId: "c1", cuenta: "personal", evento: { id: "b", summary: "Otro día", start: { dateTime: "2026-12-10T15:00:00Z" } } },
        { calendarioId: "c1", cuenta: "trabajo", evento: { id: "c", summary: "Todo el día", start: { date: "2026-12-09" }, end: { date: "2026-12-10" } } },
      ],
      calendarios: [
        { id: "c1", cuenta: "personal", resumen: "A", colorFondo: "#111111", colorTexto: "#ffffff", rol: "owner", primario: true },
        { id: "c2", cuenta: "trabajo", resumen: "B", colorFondo: "#222222", colorTexto: "#ffffff", rol: "reader", primario: false },
      ],
      fallo: null,
    });
    const tareas = async (): Promise<TareasCrudas> => ({
      valor: [
        { id: "1", content: "Vencida", priority: 4, project_id: "p", due: { date: "2026-12-01" } },
        { id: "2", content: "De hoy", priority: 1, due: { date: "2026-12-09" } },
        { id: "3", content: "Sin fecha" },
      ],
      proyectos: { p: "Frente" },
      secciones: {},
      fallo: null,
    });
    const clave = habitosTodos[0]!.clave;
    const archivo = async (n: "habitos" | "filtro"): Promise<ArchivoSfcal> =>
      n === "habitos"
        ? { ruta: "h", estado: "ok", texto: JSON.stringify({ marcas: { "2026-12-09": { [clave]: "hecho" } } }), mtimeMs: new Date(2026, 11, 9, 9, 5).getTime() }
        : ausente("filtro-tareas.json");
    const cuentas = async () => ({ cuentas: ["personal", "roto", "trabajo"], ocultos: 4 });
    const l = await sondaDia(servicio({ calendario, tareas, archivo, cuentas }), kit, ahora);
    expect(l).toContain("   cuentas: personal, roto, trabajo");
    expect(l).toContain("   calendarios visibles: 2  ·  ocultos en Calendario Z: 4");
    expect(l.find((x) => x.startsWith("   eventos en ventana:"))).toMatch(/^ {3}eventos en ventana: 3 {3}última lectura: 10:30$/);
    expect(l).toContain("   HOY (1):");
    expect(l).toContain("     10:00–11:00  Reunión");
    expect(l).toContain(`   hábitos: 1/${habitosTodos.length}   archivo escrito: 09:05`);
    expect(l).toContain("   total activas: 3  ·  vencidas: 1  ·  hoy: 1  ·  sin fecha: 1");
    expect(l).toContain("     [p1] Vencida  · Frente  · 2026-12-01");
    expect(l).toContain("     [p4] De hoy  · —  · 2026-12-09");
  });
});
