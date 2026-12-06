import { canWrite } from "../modelo";
import { zona, type Entorno, type Salida } from "./comun";
import { rfc } from "./fechas-api";
import { VERSION_CONTRATO } from "./validar";

export function sfcalEstado(e: Entorno): Salida {
  const t = e.app.tienda;
  const h = t.health;
  return {
    version_contrato: VERSION_CONTRATO,
    zona: zona(e.app),
    sync: {
      estado: h.estado,
      ultimo: t.lastSyncAt ? rfc(t.lastSyncAt, zona(e.app)) : null,
      ...(h.estado === "error" ? { mensaje: h.mensaje } : {}),
    },
    calendario_por_defecto: t.defaultWritableCalendar()?.id ?? null,
    calendarios: t.calendars.map((c) => ({
      id: c.id, nombre: c.summary, cuenta: c.accountId, escribible: canWrite(c), visible: !t.hiddenCalendarIds.has(c.id),
    })),
    todoist: {
      disponible: e.todoist?.disponible ?? false,
      proyectos: (e.todoist?.projects ?? []).map((p) => ({ id: p.id, nombre: p.name })),
    },
    modo_pruebas: e.ctx.modo_pruebas === true,
  };
}
