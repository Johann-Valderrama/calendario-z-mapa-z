import { invoke } from "@tauri-apps/api/core";
import { abrir } from "../biblioteca";
import { listarGestos, registrarGesto, type Lienzo, type Punto } from "../lienzo";
import { elementos, type Elemento } from "../modelo";
import { chipsDeVista, elegirVistaCalendario, gestoCasilla, vistaCalendarioElegida, type VistaCalendario } from "../widgets-dia";
import { casillasDe, type CierreDeTareas } from "../widgets-tareas";
import { aVista, centroCaja, cargar, ultimo } from "./comun";
import { clicLienzo } from "./conductor";
import { capturarEnlaces, pausaClic, turno } from "./opsroom";
import { Cuenta, fijo, traza } from "./traza";

export interface OpcionesCentroDeMando {
  ponerCasillas?: (idWidget: string, cajas: { id: string; caja: { x: number; y: number; width: number; height: number } }[]) => void;
  cargarDia?: () => Promise<unknown>;
}

function widget(tipo: string, x: number, w: number, liga?: string): Elemento {
  const o: Elemento = {
    id: `w:${tipo}`, type: "shape", shape: "rect", role: "widget", x, y: 0, width: w, height: 1124, rotation: 0, zIndex: 1,
    opacity: 1, locked: false, version: 1, createdAt: 0, updatedAt: 0, widget: { tipo },
  };
  if (liga) o.link = liga;
  return o;
}

const WIDGETS = (): Elemento[] => [
  widget("calendario", 0, 2280, "app:sfcal?vista=week"),
  widget("monk", 2350, 1180, "app:sfcal?vista=monkMode"),
  widget("tareas", 3600, 880, "app:sfcal?vista=tasks"),
  widget("trofeo", 4560, 790),
];

function resumen(v: number[]): { p50: number; p95: number } {
  const s = [...v].sort((a, b) => a - b);
  const q = (f: number) => s[Math.min(s.length - 1, Math.trunc(f * s.length))];
  return { p50: q(0.5), p95: q(0.95) };
}

function cronometrar(l: Lienzo, n: number): number[] {
  const ms: number[] = [];
  for (let i = 0; i < n; i++) {
    l.camara.poner({ x: l.camara.x + (i % 2 === 0 ? 12 : -12) });
    const t = performance.now();
    l.cuadro();
    ms.push(performance.now() - t);
  }
  return ms;
}

async function paginaReal(): Promise<Elemento[] | null> {
  const modo = await invoke<string | null>("plugin:relanzar|modo_utileria").catch(() => null);
  if (modo !== "centro-de-mando") return null;
  const id = await invoke<string | null>("plugin:relanzar|entorno", { nombre: "SFMAP_QA_PAGE" }).catch(() => null);
  if (!id) return null;
  try {
    return elementos((await abrir(id)).documento);
  } catch {
    return null;
  }
}

export async function costeDelPanelReal(l: Lienzo): Promise<void> {
  const els = await paginaReal();
  if (!els) return;
  l.camara.poner({ x: 2830, y: 1300, zoom: 0.34 });
  const medir = (e: Elemento[]) => {
    cargar(l, e);
    cronometrar(l, 10);
    return resumen(cronometrar(l, 60));
  };
  const con = medir(els);
  const sin = medir(els.filter((e) => e.role !== "widget"));
  traza(`PANEL_REAL con widgets · p50=${fijo(con.p50, 2)} p95=${fijo(con.p95, 2)} ms · ${els.length} elementos`);
  traza(`PANEL_REAL sin widgets · p50=${fijo(sin.p50, 2)} p95=${fijo(sin.p95, 2)} ms (línea base iter-2)`);
  traza(`PANEL_REAL precio del DÍA · p50 +${fijo(con.p50 - sin.p50, 2)} ms · p95 +${fijo(con.p95 - sin.p95, 2)} ms`);
}

export async function pruebaCentroDeMando(l: Lienzo, op: OpcionesCentroDeMando = {}): Promise<void> {
  const k = new Cuenta();
  const exigir = (q: string, c: boolean) => k.exigir(q, c);
  const widgets = WIDGETS();
  cargar(l, widgets);
  l.camara.poner({ x: 2670, y: 562, zoom: 0.34 });
  l.ponerHerramienta("seleccionar");

  const previa = vistaCalendarioElegida();
  const tocar = async (p: Punto) => { await pausaClic(); clicLienzo(l, aVista(l, p)); await turno(); };
  const pulsar = async (v: VistaCalendario) => {
    const e = l.porId("w:calendario");
    const chip = e && chipsDeVista(e).find((c) => c.vista === v);
    if (chip) await tocar({ x: chip.caja.x + chip.caja.width / 2, y: chip.caja.y + chip.caja.height / 2 });
  };
  try {
    elegirVistaCalendario("semana");
    await pulsar("mes");
    exigir("pulsar MES conmuta la vista", vistaCalendarioElegida() === "mes");
    await pulsar("dia");
    exigir("pulsar 1D conmuta la vista", vistaCalendarioElegida() === "dia");
    await pulsar("semana");
    exigir("y se vuelve a 7D", vistaCalendarioElegida() === "semana");
    exigir("conmutar no selecciona el widget", l.seleccion.vacia);
    const cal = l.porId("w:calendario");
    if (cal) {
      await tocar(centroCaja(cal));
      exigir("el cuerpo del widget sigue seleccionando", l.seleccion.tiene("w:calendario"));
    }
    l.seleccion.limpiar();
  } finally {
    elegirVistaCalendario(previa);
  }

  const abiertas: string[] = [];
  const soltar = capturarEnlaces(abiertas);
  try {
    const dobleClic = async (id: string) => {
      const e = l.porId(id);
      if (!e) return;
      const p = aVista(l, centroCaja(e));
      clicLienzo(l, p);
      clicLienzo(l, p);
      await turno();
    };
    await dobleClic("w:calendario");
    exigir("el CALENDARIO lleva a la vista de semana", ultimo(abiertas) === "app:sfcal?vista=week");
    await dobleClic("w:monk");
    exigir("MONK MODE lleva a SU vista", ultimo(abiertas) === "app:sfcal?vista=monkMode");
    await dobleClic("w:tareas");
    exigir("TAREAS lleva a la vista de tareas de Calendario Z (no a la app ajena)", ultimo(abiertas) === "app:sfcal?vista=tasks");
    const cuantas = abiertas.length;
    const monk = l.porId("w:monk");
    if (monk) await tocar(centroCaja(monk));
    exigir("un clic SIMPLE no abre ninguna app", abiertas.length === cuantas);
  } finally {
    soltar();
  }
  exigir("Calendario Z está donde el esquema la busca", false);
  exigir("Todoist está donde el esquema la busca", false);

  const cerradas: string[] = [];
  const despachadas = new Set<string>();
  const captura: CierreDeTareas = {
    pulsarCasilla: async (id) => { if (despachadas.has(id)) return false; despachadas.add(id); cerradas.push(id); return true; },
    pulsarEn: async (w, p, m) => {
      const c = casillasDe(w).find(({ caja }) => p.x >= caja.x - (m ?? 5) && p.x <= caja.x + caja.width + (m ?? 5)
        && p.y >= caja.y - (m ?? 5) && p.y <= caja.y + caja.height + (m ?? 5));
      return c ? captura.pulsarCasilla(c.id) : false;
    },
  };
  const real = listarGestos().find((g) => g.id === "widgets-dia:casilla");
  const quitar = registrarGesto(gestoCasilla(captura, () => 0));
  const tocarCasilla = async (p: Punto) => {
    await pausaClic();
    op.ponerCasillas?.("w:tareas", [
      { id: "tarea-A", caja: { x: 3620, y: 120, width: 19, height: 19 } },
      { id: "tarea-B", caja: { x: 3620, y: 182, width: 19, height: 19 } },
    ]);
    clicLienzo(l, aVista(l, p));
    await turno();
  };
  try {
    await tocarCasilla({ x: 3629, y: 129 });
    exigir("pulsar la casilla despacha SU tarea", ultimo(cerradas) === "tarea-A");
    await tocarCasilla({ x: 3629, y: 191 });
    exigir("y la de al lado despacha la suya", ultimo(cerradas) === "tarea-B");
    const antesN = cerradas.length;
    await tocarCasilla({ x: 3800, y: 129 });
    exigir("pulsar el título de la tarea NO la cierra", cerradas.length === antesN);
    await tocarCasilla({ x: 3629, y: 129 });
    exigir("una tarea ya palomeada no se manda dos veces", cerradas.length === antesN);
  } finally {
    quitar();
    if (real) registrarGesto(real);
    op.ponerCasillas?.("w:tareas", []);
  }

  cronometrar(l, 10);
  const conW = resumen(cronometrar(l, 60));
  cargar(l, widgets.map((w) => ({ ...w, role: "card" })));
  cronometrar(l, 10);
  const sinW = resumen(cronometrar(l, 60));
  traza(`CENTRO_MANDO fotograma CON widgets · p50=${fijo(conW.p50, 2)} p95=${fijo(conW.p95, 2)} ms`);
  traza(`CENTRO_MANDO fotograma SIN widgets · p50=${fijo(sinW.p50, 2)} p95=${fijo(sinW.p95, 2)} ms`);
  traza(`CENTRO_MANDO precio de los 3 widgets · p50 +${fijo(conW.p50 - sinW.p50, 2)} ms · p95 +${fijo(conW.p95 - sinW.p95, 2)} ms`);
  exigir("el fotograma con widgets se mantiene bajo 30 ms en p95", conW.p95 < 30);
  traza(k.cierre("CENTRO_MANDO"));
}
