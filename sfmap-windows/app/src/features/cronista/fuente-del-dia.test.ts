import { describe, expect, test } from "vitest";
import { crearDateKit } from "../dia";
import { crearCiclo, type Servicio } from "../fuentes-dia";
import type { ModoBiblioteca } from "../nube";
import { crearCronista, crearFuenteDelDia } from "./index";

const kit = crearDateKit("America/Bogota");
const vaciar = () => new Promise<void>((r) => setTimeout(r, 0));

const POR_RONDA = 2;

const LOCAL: ModoBiblioteca = { tipo: "local" };
const NUBE: ModoBiblioteca = { tipo: "nube", anfitrion: "falso.supabase.test" };
const A_MEDIAS: ModoBiblioteca = { tipo: "incompleta", problema: "Completa MC_SUPABASE_URL, MC_SUPABASE_KEY y MC_USER_ID (UUID)" };

function montar() {
  const lecturas = { calendario: 0, tareas: 0, habitos: 0, mrr: 0 };
  const servicio: Servicio = {
    calendario: async () => { lecturas.calendario++; return { valor: null, calendarios: [], fallo: "sin token" }; },
    tareas: async () => { lecturas.tareas++; return { valor: null, proyectos: {}, secciones: {}, fallo: "sin token" }; },
    completadas: async () => ({ valor: null, fallo: "sin token" }),
    cerrarTarea: async () => null,
    archivo: async (n) => { if (n === "habitos") lecturas.habitos++; return { ruta: n, estado: "ausente", texto: null, mtimeMs: null }; },
    cuentas: async () => ({ cuentas: [], ocultos: 0 }),
  };
  const base = { servicio, kit, ahora: () => new Date(Date.UTC(2026, 11, 5, 15, 0, 0)), programar: () => () => undefined };
  const local = crearCiclo(base);
  const cronista = crearCronista({ ...base, mrr: async () => { lecturas.mrr++; return { filas: [], fallo: null }; } });
  return { lecturas, local, cronista, fuente: crearFuenteDelDia(local, cronista) };
}

describe("una sola fuente del dia por vez: cada fuente se lee una vez, nunca dos", () => {
  test("en local queda el ciclo de los widgets y el MRR no se lee", async () => {
    const m = montar();
    expect(m.fuente.encender(LOCAL)).toBe(m.local);
    await vaciar();
    expect(m.lecturas).toEqual({ calendario: 1, tareas: 1, habitos: POR_RONDA, mrr: 0 });
  });

  test("con la nube completa el Cronista reemplaza al ciclo: cada fuente una vez y el MRR una vez", async () => {
    const m = montar();
    expect(m.fuente.encender(NUBE)).toBe(m.cronista);
    await vaciar();
    expect(m.lecturas).toEqual({ calendario: 1, tareas: 1, habitos: POR_RONDA, mrr: 1 });
  });

  test("con la nube a medias se queda el ciclo local y el MRR no se lee", async () => {
    const m = montar();
    expect(m.fuente.encender(A_MEDIAS)).toBe(m.local);
    await vaciar();
    expect(m.lecturas).toEqual({ calendario: 1, tareas: 1, habitos: POR_RONDA, mrr: 0 });
  });

  test("control: encendiendo los dos a la vez el contador ve cada fuente dos veces", async () => {
    const m = montar();
    m.local.encender();
    m.cronista.encender();
    await vaciar();
    expect(m.lecturas).toEqual({ calendario: 2, tareas: 2, habitos: 2 * POR_RONDA, mrr: 1 });
  });

  test("antes de encender no se lee nada y el estado sale vacio", async () => {
    const m = montar();
    await vaciar();
    expect(m.lecturas).toEqual({ calendario: 0, tareas: 0, habitos: 0, mrr: 0 });
    expect(m.fuente.activa()).toBe(m.local);
    expect(m.fuente.estado().eventos.valor).toBeUndefined();
  });

  test("refrescarTodo y estado van al que esta activo", async () => {
    const m = montar();
    m.fuente.encender(NUBE);
    await vaciar();
    await m.fuente.refrescarTodo();
    expect(m.lecturas).toEqual({ calendario: 2, tareas: 2, habitos: 2 * POR_RONDA, mrr: 2 });
    expect("mrr" in m.fuente.estado()).toBe(true);
  });
});
