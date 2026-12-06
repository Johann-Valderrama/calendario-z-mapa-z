import type { CalEvent } from "./calendario";
import type { DateKit } from "./datekit";
import { plegar } from "./habitos";

export const TOTAL_DIAS = 90;
const DIA_UNO = { year: 2026, month: 1, day: 1 };
const ULTIMO_DIA = { year: 2026, month: 3, day: 31 };

export const inicio = (kit: DateKit): Date => kit.fecha(DIA_UNO.year, DIA_UNO.month, DIA_UNO.day);
export const fin = (kit: DateKit): Date => kit.fecha(ULTIMO_DIA.year, ULTIMO_DIA.month, ULTIMO_DIA.day);

const diaCivil = (kit: DateKit, d: Date): number => {
  const c = kit.componentes(d);
  const t = new Date(0);
  t.setUTCFullYear(c.year, c.month - 1, c.day);
  return Math.round(t.getTime() / 86_400_000);
};

export function dayNumber(kit: DateKit, ahora: Date): number {
  const d = diaCivil(kit, ahora) - diaCivil(kit, inicio(kit)) + 1;
  return Math.min(Math.max(d, 0), TOTAL_DIAS);
}

export interface Bloque {
  desde: number;
  hasta: number;
  hora: string;
  titulo: string;
  nota: string;
  estrella: boolean;
}

export interface BloqueVivo extends Bloque {
  id: string;
}

const b = (desde: number, hasta: number, hora: string, titulo: string, nota: string, estrella: boolean): Bloque => ({ desde, hasta, hora, titulo, nota, estrella });

const ENTRE_SEMANA: readonly Bloque[] = [
  b(360, 390, "6:00", "Despertar", "La misma hora todos los días. Agua antes que pantalla.", true),
  b(390, 720, "6:30–12:00", "Bloque profundo", "Lo que más fricción da, en el pico del día. Una sola cosa.", true),
  b(750, 840, "12:30–14:00", "Entrenar", "Mover el cuerpo a media jornada rompe el bajón de la tarde.", false),
  b(840, 870, "14:00", "Comida", "Proteína primero. Los carbos aquí te tumban la tarde.", false),
  b(900, 1020, "15:00–17:00", "Ejecución", "Lo que ya está decidido: construir, editar, despachar.", false),
  b(1050, 1200, "17:30–20:00", "Trabajo ligero", "Responder, sueltas, lo que no exige el pico.", false),
  b(1200, 1260, "20:00–21:00", "Cierre", "Sin pantallas. Revisar el día por escrito.", true),
  b(1320, 1380, "22:00", "Cama", "Ocho horas. Cuarto fresco, oscuro, teléfono fuera.", false),
];

const FIN_DE_SEMANA: readonly Bloque[] = [
  b(360, 390, "6:00", "Despertar", "El fin de semana no negocia la hora de despertar.", true),
  b(390, 600, "6:30–10:00", "Bloque profundo", "Versión corta de fin de semana.", true),
  b(600, 720, "10:00–12:00", "Entrenar", "Sesión larga, sin prisa.", false),
  b(750, 780, "12:30", "Comida", "Proteína primero.", false),
  b(800, 1200, "tarde", "Libre", "Gente, descanso, nada de pantalla obligatoria.", false),
  b(1200, 1260, "20:00–21:00", "Cierre", "Revisar la semana por escrito.", true),
  b(1320, 1380, "22:00", "Cama", "Ocho horas.", false),
];

export function rutina(kit: DateKit, fecha: Date): readonly Bloque[] {
  const weekday = kit.componentes(fecha).weekday;
  return weekday === 1 || weekday === 7 ? FIN_DE_SEMANA : ENTRE_SEMANA;
}

export function protocolo(titulo: string): { nota: string; estrella: boolean } {
  const t = plegar(titulo);
  const tiene = (...ks: string[]) => ks.some((k) => t.includes(k));
  if (tiene("despertar", "rutina de despertar")) return { nota: "La misma hora todos los días. Agua antes que pantalla.", estrella: true };
  if (tiene("deep work", "bloque", "profundo", "enfoque")) return { nota: "Una sola cosa, la de mayor fricción, en el pico del día.", estrella: true };
  if (tiene("gym", "entren", "pesas", "correr", "nata")) return { nota: "Mover el cuerpo a media jornada rompe el bajón de la tarde.", estrella: false };
  if (tiene("nsdr", "siesta", "descanso")) return { nota: "Después de comer, que es donde sirve.", estrella: false };
  if (tiene("comida", "comer", "desayuno", "cena")) return { nota: "Proteína primero. La última comida, lejos de la cama.", estrella: false };
  if (tiene("construc", "ejecuc", "build")) return { nota: "Lo que ya está decidido. Aquí no se decide, se despacha.", estrella: false };
  if (tiene("ligero", "light", "sueltas", "responder")) return { nota: "Lo que no exige el pico. Sal un rato a la luz de la tarde.", estrella: false };
  if (tiene("cierre", "nocturna")) return { nota: "Sin pantallas. Revisar el día por escrito antes de dormir.", estrella: true };
  if (tiene("cama", "dormir")) return { nota: "Ocho horas. Cuarto fresco, oscuro, teléfono fuera.", estrella: false };
  if (tiene("planea", "planific", "review")) return { nota: "Lo que no se planea se improvisa, y lo improvisado no compone.", estrella: false };
  return { nota: "", estrella: false };
}

export function limpiarNota(raw: string | null | undefined): string {
  const s = raw?.trim();
  if (!s) return "";
  return s.replace(/\s*\[[a-z0-9-]+\]\s*$/i, "").trim();
}

export function bloquesDeHoy(kit: DateKit, eventos: readonly CalEvent[], fecha: Date): BloqueVivo[] {
  const reales = eventos.filter((e) => !e.isAllDay && e.status !== "cancelled");
  if (reales.length === 0) {
    return rutina(kit, fecha).map((r) => ({ ...r, id: `canon·${r.hora}·${r.titulo}` }));
  }
  const inicioDia = kit.startOfDay(fecha);
  const finDelSiguiente = kit.addDays(inicioDia, 1).getTime();
  return reales
    .map((e): BloqueVivo => {
      const desde = e.start < inicioDia ? 0 : kit.minutesIntoDay(e.start);
      const crudoHasta = kit.minutesIntoDay(e.end);
      const hasta = e.end.getTime() > finDelSiguiente || crudoHasta <= desde ? 1440 : crudoHasta;
      const prot = protocolo(e.summary);
      const notas = limpiarNota(e.notes);
      return {
        id: e.id,
        desde,
        hasta,
        hora: `${kit.timeShort(e.start)}–${kit.timeShort(e.end)}`,
        titulo: e.summary,
        nota: notas === "" ? prot.nota : notas,
        estrella: prot.estrella && !e.summary.includes("⭐"),
      };
    })
    .sort((x, y) => (x.desde !== y.desde ? x.desde - y.desde : x.titulo < y.titulo ? -1 : x.titulo > y.titulo ? 1 : 0));
}

export const MonkMode = { dayNumber, rutina, protocolo, limpiarNota, bloquesDeHoy, totalDays: TOTAL_DIAS };
