import { GDate, type DateKit } from "../dia";
import type { Lectura } from "../fuentes-dia";
import type { MrrCrudo } from "../nube";

export interface PuntoMrr { dia: string; mrr: number; subs: number }
export type FuenteMrr = () => Promise<MrrCrudo>;

export async function leerPuntosMrr(fuente: FuenteMrr, kit: DateKit, ahora: () => Date): Promise<Lectura<PuntoMrr[]>> {
  try {
    const c = await fuente();
    if (c.filas === null) return { fallo: c.fallo ?? undefined };
    const hoy = GDate.formatDay(ahora(), kit.zona);
    const puntos: PuntoMrr[] = [];
    for (const f of c.filas) {
      if (f.date === hoy || (f.mrr_cents ?? 0) <= 0 || (f.active_subs ?? 0) <= 0) continue;
      puntos.push({ dia: f.date, mrr: f.mrr_cents! / 100, subs: f.active_subs! });
    }
    if (puntos.length === 0) return { fallo: "sin días cerrados en la tabla" };
    return { valor: puntos.reverse(), alDia: ahora() };
  } catch (e) {
    return { fallo: String(e) };
  }
}
