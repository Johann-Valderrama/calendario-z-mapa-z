import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { crearDateKit } from "../dia";
import type { Servicio } from "../fuentes-dia";
import type { FilaMrr, MrrCrudo, ModoBiblioteca } from "../nube";
import { arrancarCronista, crearCronista, leerPuntosMrr, PERIODO_MRR_MS, VARA_MRR_MS } from "./index";

const kit = crearDateKit("America/Bogota");
const INICIO = Date.UTC(2026, 11, 5, 15, 0, 0);
const vaciar = () => new Promise<void>((r) => setTimeout(r, 0));

const LOCAL: ModoBiblioteca = { tipo: "local" };
const NUBE: ModoBiblioteca = { tipo: "nube", anfitrion: "falso.supabase.test" };
const A_MEDIAS: ModoBiblioteca = { tipo: "incompleta", problema: "Completa MC_SUPABASE_URL, MC_SUPABASE_KEY y MC_USER_ID (UUID)" };

function reloj() {
  let t = 0;
  const tareas: { cada: number; proximo: number; f: () => void; vivo: boolean }[] = [];
  const volver: (() => void)[] = [];
  return {
    ahora: () => new Date(INICIO + t),
    transcurrido: () => t,
    programar: (f: () => void, cada: number) => {
      const x = { cada, proximo: t + cada, f, vivo: true };
      tareas.push(x);
      return () => { x.vivo = false; };
    },
    alVolver: (cb: () => void) => {
      volver.push(cb);
      return () => { volver.splice(volver.indexOf(cb), 1); };
    },
    volver: () => volver.forEach((cb) => cb()),
    vivas: () => tareas.filter((x) => x.vivo).length,
    async avanzar(ms: number) {
      const fin = t + ms;
      for (;;) {
        const sig = tareas.filter((x) => x.vivo && x.proximo <= fin).sort((a, b) => a.proximo - b.proximo)[0];
        if (!sig) break;
        t = sig.proximo;
        sig.proximo += sig.cada;
        sig.f();
        await vaciar();
      }
      t = fin;
    },
  };
}

type Reloj = ReturnType<typeof reloj>;

function fuentes(r: Reloj, mrr: () => Promise<MrrCrudo> = async () => ({ filas: [], fallo: null })) {
  const marcas: Record<string, number[]> = { calendario: [], tareas: [], habitos: [], mrr: [] };
  const toca = (n: string) => {
    if (marcas[n][marcas[n].length - 1] !== r.transcurrido()) marcas[n].push(r.transcurrido());
  };
  const servicio: Servicio = {
    calendario: async () => { toca("calendario"); return { valor: null, calendarios: [], fallo: "sin token" }; },
    tareas: async () => { toca("tareas"); return { valor: null, proyectos: {}, secciones: {}, fallo: "sin token" }; },
    completadas: async () => ({ valor: null, fallo: "sin token" }),
    cerrarTarea: async () => null,
    archivo: async (n) => { if (n === "habitos") toca("habitos"); return { ruta: n, estado: "ausente", texto: null, mtimeMs: null }; },
    cuentas: async () => ({ cuentas: [], ocultos: 0 }),
  };
  return { marcas, servicio, mrr: async () => { toca("mrr"); return mrr(); } };
}

function montar(r: Reloj, f: ReturnType<typeof fuentes>, alCambiar?: () => void) {
  return crearCronista({ servicio: f.servicio, kit, ahora: r.ahora, programar: r.programar, alVolver: r.alVolver, alCambiar, mrr: f.mrr });
}

const entre = (marcas: number[]) => marcas.slice(1).map((m, i) => m - marcas[i]);
const fila = (date: string, mrr_cents: number | null, active_subs: number | null): FilaMrr => ({ date, mrr_cents, active_subs });

describe("el Cronista solo se enciende con la nube completa (A-1.20, B-2.10)", () => {
  test("en local no hay ninguna fuente ni ningun reloj, ni tras una hora", async () => {
    const r = reloj();
    const f = fuentes(r);
    const c = montar(r, f);
    expect(arrancarCronista(LOCAL, c)).toBe(false);
    await r.avanzar(3_600_000);
    expect(Object.values(f.marcas).map((m) => m.length)).toEqual([0, 0, 0, 0]);
    expect(r.vivas()).toBe(0);
  });

  test("con la nube a medias tampoco se enciende (se muestra el error, no se lee nada)", async () => {
    const r = reloj();
    const f = fuentes(r);
    expect(arrancarCronista(A_MEDIAS, montar(r, f))).toBe(false);
    await r.avanzar(3_600_000);
    expect(Object.values(f.marcas).flat()).toEqual([]);
  });

  test("con la nube completa se enciende y lee las cuatro fuentes de inmediato", async () => {
    const r = reloj();
    const f = fuentes(r);
    expect(arrancarCronista(NUBE, montar(r, f))).toBe(true);
    await vaciar();
    expect(Object.values(f.marcas).map((m) => m.length)).toEqual([1, 1, 1, 1]);
  });
});

describe("cada fuente se consulta a su periodo (reloj simulado)", () => {
  test("calendario 180 s, tareas 120 s, habitos 15 s y MRR 1800 s, durante una hora", async () => {
    const r = reloj();
    const f = fuentes(r);
    montar(r, f).encender();
    await vaciar();
    await r.avanzar(3_600_000);
    const { calendario, tareas, habitos, mrr } = f.marcas;
    expect([calendario.length, tareas.length, habitos.length, mrr.length]).toEqual([1 + 20, 1 + 30, 1 + 240, 1 + 2]);
    expect(new Set(entre(calendario))).toEqual(new Set([180_000]));
    expect(new Set(entre(tareas))).toEqual(new Set([120_000]));
    expect(new Set(entre(habitos))).toEqual(new Set([15_000]));
    expect(new Set(entre(mrr))).toEqual(new Set([1_800_000]));
    expect(PERIODO_MRR_MS).toBe(1_800_000);
    expect(VARA_MRR_MS).toBe(6 * 3_600_000);
  });

  test("encender dos veces no duplica relojes y apagar los detiene todos", async () => {
    const r = reloj();
    const f = fuentes(r);
    const c = montar(r, f);
    c.encender();
    c.encender();
    expect(r.vivas()).toBe(4);
    await vaciar();
    expect(f.marcas.mrr.length).toBe(1);
    c.apagar();
    expect(r.vivas()).toBe(0);
    await r.avanzar(3_600_000);
    expect(f.marcas.mrr.length).toBe(1);
  });

  test("volver a la ventana refresca las cuatro fuentes sin esperar al reloj", async () => {
    const r = reloj();
    const f = fuentes(r);
    montar(r, f).encender();
    await vaciar();
    await r.avanzar(1_000);
    r.volver();
    await vaciar();
    expect(Object.values(f.marcas).map((m) => m.length)).toEqual([2, 2, 2, 2]);
    expect(Object.values(f.marcas).map((m) => m[1])).toEqual([1_000, 1_000, 1_000, 1_000]);
  });

  test("una lectura del MRR que sigue en vuelo no se solapa con la siguiente", async () => {
    const r = reloj();
    let suelta: () => void = () => {};
    let primera = true;
    const f = fuentes(r, () => {
      if (!primera) return Promise.resolve<MrrCrudo>({ filas: [], fallo: null });
      primera = false;
      return new Promise<MrrCrudo>((res) => { suelta = () => res({ filas: [], fallo: null }); });
    });
    const c = montar(r, f);
    c.encender();
    await vaciar();
    void c.refrescarMrr();
    await vaciar();
    expect(f.marcas.mrr.length).toBe(1);
    suelta();
    await vaciar();
    await r.avanzar(1_000);
    await c.refrescarMrr();
    expect(f.marcas.mrr.length).toBe(2);
  });
});

describe("el MRR y la huella de contenido", () => {
  const dias = (...f: FilaMrr[]): MrrCrudo => ({ filas: f, fallo: null });

  test("descarta hoy, los ceros y los nulos, y deja los dias en orden ascendente", async () => {
    const ahora = () => kit.fecha(2026, 12, 5, 10, 0);
    const l = await leerPuntosMrr(async () => dias(
      fila("2026-12-05", 900_000, 450), fila("2026-12-04", 820_000, 410), fila("2026-12-03", 0, 0), fila("2026-12-02", null, null),
      fila("2026-12-01", 800_000, 400), fila("2026-11-30", 810_000, 0),
    ), kit, ahora);
    expect(l.valor).toEqual([{ dia: "2026-12-01", mrr: 8000, subs: 400 }, { dia: "2026-12-04", mrr: 8200, subs: 410 }]);
    expect(l.alDia).toEqual(ahora());
    expect(l.fallo).toBeUndefined();
  });

  test("sin dias cerrados, sin credenciales o con un servicio roto es un fallo con motivo, nunca una serie vacia", async () => {
    const ahora = () => kit.fecha(2026, 12, 5, 10, 0);
    expect((await leerPuntosMrr(async () => dias(fila("2026-12-05", 1, 1)), kit, ahora)).fallo).toBe("sin días cerrados en la tabla");
    expect((await leerPuntosMrr(async () => dias(), kit, ahora)).fallo).toBe("sin días cerrados en la tabla");
    expect(await leerPuntosMrr(async () => ({ filas: null, fallo: "sin credenciales de la nube" }), kit, ahora)).toEqual({ fallo: "sin credenciales de la nube" });
    expect((await leerPuntosMrr(async () => { throw new Error("boom"); }, kit, ahora)).fallo).toContain("boom");
    expect((await leerPuntosMrr(async () => ({ filas: null, fallo: null }), kit, ahora)).valor).toBeUndefined();
  });

  test("un fallo conserva la ultima lectura buena y su hora; repintar solo si el contenido cambio", async () => {
    const r = reloj();
    let respuesta: MrrCrudo = dias(fila("2026-12-04", 820_000, 410));
    const f = fuentes(r, async () => respuesta);
    let avisos = 0;
    const c = montar(r, f, () => { avisos += 1; });
    c.encender();
    await vaciar();
    const buena = c.estado().mrr;
    expect(buena.valor).toEqual([{ dia: "2026-12-04", mrr: 8200, subs: 410 }]);
    const tras = avisos;
    expect(tras).toBeGreaterThan(0);

    await r.avanzar(PERIODO_MRR_MS);
    expect(avisos).toBe(tras);
    expect(c.estado().mrr.alDia).toEqual(new Date(INICIO + PERIODO_MRR_MS));

    respuesta = { filas: null, fallo: "HTTP 503" };
    await r.avanzar(PERIODO_MRR_MS);
    const caido = c.estado().mrr;
    expect(caido.valor).toEqual(buena.valor);
    expect(caido.alDia).toEqual(new Date(INICIO + PERIODO_MRR_MS));
    expect(caido.fallo).toBe("HTTP 503");
    expect(avisos).toBe(tras);

    respuesta = dias(fila("2026-12-04", 830_000, 411));
    await r.avanzar(PERIODO_MRR_MS);
    expect(avisos).toBe(tras + 1);
    expect(c.estado().mrr.fallo).toBeUndefined();
  });

  test("el estado que se entrega es una copia: pintar no puede alterar al Cronista", async () => {
    const r = reloj();
    const c = montar(r, fuentes(r));
    const e = c.estado();
    e.mrr = { fallo: "alterado" };
    expect(c.estado().mrr.fallo).toBeUndefined();
  });
});

test("el Cronista no toca el lienzo guardado: ningun archivo de la feature importa la biblioteca", () => {
  const dir = new URL("./", import.meta.url);
  for (const nombre of readdirSync(dir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))) {
    expect(readFileSync(new URL(nombre, dir), "utf8"), nombre).not.toMatch(/from "\.\.\/biblioteca"/);
  }
});
