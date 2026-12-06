import { filtroVacio, type CalEvent, type CalendarInfo, type DateKit, type FiltroTareas } from "../dia";
import { lecturaVacia, type EstadoHabitos, type Lectura, type TareaDia } from "./tipos";

export const VARA_CALENDARIO_MS = 5 * 60_000;
export const VARA_TAREAS_MS = 5 * 60_000;
export const VARA_HABITOS_MS = 15 * 60_000;

export interface EstadoDia {
  eventos: Lectura<CalEvent[]>;
  calendarios: CalendarInfo[];
  tareas: Lectura<TareaDia[]>;
  completadas: Lectura<TareaDia[]>;
  habitos: Lectura<EstadoHabitos>;
  filtro: FiltroTareas;
}

export const estadoVacio = (): EstadoDia => ({
  eventos: lecturaVacia(),
  calendarios: [],
  tareas: lecturaVacia(),
  completadas: lecturaVacia(),
  habitos: lecturaVacia(),
  filtro: filtroVacio(),
});

const lista = (s: ReadonlySet<unknown>): string => [...s].map(String).sort().join(",");

export function huella(e: EstadoDia): string {
  const ev = (e.eventos.valor ?? []).map((x) => `${x.id}|${x.summary}|${x.start.getTime() / 1000}|${x.end.getTime() / 1000}`);
  const ta = [...(e.tareas.valor ?? []), ...(e.completadas.valor ?? [])].map((t) => `${t.estado ?? ""}|${t.contenido}|${t.dia ?? ""}|${t.hora ?? ""}|${t.prioridad}`);
  const ha = Object.entries(e.habitos.valor?.marcas ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`);
  const fallos = [e.eventos.fallo, e.tareas.fallo, e.habitos.fallo].map((f) => f ?? "");
  const fi = `f:${lista(e.filtro.frentes)}|p:${lista(e.filtro.prioridades)}|e:${lista(e.filtro.etiquetas)}|h:${e.filtro.horizonte}`;
  return [...ev, "·", ...ta, "·", ...ha, "·", "·", fi, "·", ...fallos].join(";");
}

export function fresca(cuando: Date | undefined, varaMs: number, ahora: Date): boolean {
  return cuando !== undefined && ahora.getTime() - cuando.getTime() <= varaMs;
}

export const sello = (cuando: Date | undefined, kit: DateKit): string | null => (cuando === undefined ? null : kit.timeShort(cuando));

type Segmentador = new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> };

export const primeros = (s: string, n: number): string => {
  const Segmenter = (Intl as unknown as { Segmenter: Segmentador }).Segmenter;
  const g = [...new Segmenter(undefined, { granularity: "grapheme" }).segment(s)];
  return g.slice(0, n).map((x) => x.segment).join("");
};

export interface SelloCabecera {
  texto: string;
  rojo: boolean;
}

export function selloCabecera(l: Lectura<unknown>, varaMs: number, ahora: Date, kit: DateKit): SelloCabecera {
  const h = sello(l.alDia, kit);
  if (h !== null) {
    return fresca(l.alDia, varaMs, ahora) ? { texto: `al día ${h}`, rojo: false } : { texto: `sin dato desde ${h}`, rojo: true };
  }
  return { texto: l.fallo !== undefined ? `sin dato · ${primeros(l.fallo, 38)}` : "sin lectura", rojo: true };
}

export function ventana(kit: DateKit, hoy: Date): [Date, Date] {
  const a = kit.startOfWeek(kit.startOfMonth(hoy));
  const b = kit.startOfWeek(hoy);
  const desde = kit.addDays(a.getTime() < b.getTime() ? a : b, -1);
  return [desde, kit.addDays(desde, 50)];
}
