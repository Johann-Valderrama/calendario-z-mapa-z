import { GDate, prioridadDelApi, type DateKit } from "../dia";
import type { Lectura, Servicio, TareaCruda, TareaDia } from "./tipos";

export function aTareaDia(t: TareaCruda, frentes: Record<string, string>, secciones: Record<string, string>): TareaDia {
  const bruto = t.due?.datetime ?? t.due?.date ?? "";
  const conHora = bruto.includes("T");
  return {
    id: t.id,
    contenido: t.content,
    prioridad: prioridadDelApi(t.priority ?? 1),
    dia: bruto === "" ? null : bruto.slice(0, 10),
    hora: conHora && bruto.length >= 16 ? bruto.slice(11, 16) : null,
    frente: t.project_id != null ? (frentes[t.project_id] ?? null) : null,
    frenteId: t.project_id ?? null,
    etiquetas: t.labels ?? [],
    estado: t.section_id != null ? (secciones[t.section_id] ?? null) : null,
  };
}

export async function leerTareas(srv: Servicio, ahora: () => Date): Promise<Lectura<TareaDia[]>> {
  try {
    const c = await srv.tareas();
    if (c.valor === null) return { fallo: c.fallo ?? undefined };
    return { valor: c.valor.map((t) => aTareaDia(t, c.proyectos, c.secciones)), alDia: ahora() };
  } catch (e) {
    return { fallo: String(e) };
  }
}

const texto = (v: unknown): string | null => (typeof v === "string" ? v : null);

export async function leerCompletadas(srv: Servicio, kit: DateKit, ahora: () => Date): Promise<Lectura<TareaDia[]>> {
  const ya = ahora();
  const desde = kit.startOfDay(ya);
  try {
    const c = await srv.completadas(GDate.format(desde), GDate.format(kit.addDays(desde, 1)));
    if (c.valor === null) return { fallo: c.fallo ?? undefined };
    const dia = GDate.formatDay(ya, kit.zona);
    const tareas: TareaDia[] = [];
    for (const t of c.valor) {
      const contenido = texto(t.content);
      if (contenido === null) continue;
      tareas.push({
        id: texto(t.task_id) ?? texto(t.id) ?? contenido,
        contenido,
        prioridad: 4,
        dia,
        hora: null,
        frente: null,
        frenteId: texto(t.project_id),
        etiquetas: [],
        estado: null,
      });
    }
    return { valor: tareas, alDia: ya };
  } catch (e) {
    return { fallo: String(e) };
  }
}

export async function cerrarTarea(srv: Servicio, id: string): Promise<string | null> {
  try {
    return await srv.cerrarTarea(id);
  } catch (e) {
    return String(e);
  }
}
