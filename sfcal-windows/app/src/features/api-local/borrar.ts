import type { CalEvent } from "../modelo";
import { ErrorApi } from "./errores";
import {
  buscarTarea, escrituras, eventoCorto, exigirCalendarioPruebas, exigirEscribible, exigirIdDefinitivo, exigirTareaPruebas,
  exigirTodoist, incierto, listarDia, rechazo, tareaCorta, uuidDe, type Args, type Entorno, type Salida,
} from "./comun";

const cambio = () => new ErrorApi("CAMBIO_DESDE_LA_VISTA", "Cambió desde el paso 1.", "Repite el paso 1 y muestra a la persona la versión nueva.");

export async function sfcalBorrar(e: Entorno, args: Args): Promise<Salida> {
  const id = args.id as string;
  exigirIdDefinitivo(id);
  const s = await (args.tipo === "tarea" ? borrarTarea(e, id, args) : borrarEvento(e, id, args));
  return { ...s, contenido_no_confiable: true };
}

function eventoVivo(e: Entorno, id: string): CalEvent | null {
  const ev = e.app.tienda.event(id);
  return ev && ev.status !== "cancelled" ? ev : null;
}

async function borrarEvento(e: Entorno, id: string, args: Args): Promise<Salida> {
  const { app } = e;
  const paso1 = e.ctx.paso === 1;
  const ev = eventoVivo(e, id);
  if (!ev) {
    if (paso1) throw new ErrorApi("NO_ENCONTRADO", `No hay ningún evento con id ${id}.`);
    return { resultado: "confirmado", ya_borrado: true };
  }
  const cal = app.tienda.calendar(ev.calendarId);
  if (!cal) throw new ErrorApi("NO_ENCONTRADO", `El calendario del evento ${id} ya no está.`);
  exigirEscribible(app, cal);
  exigirCalendarioPruebas(e, cal);
  const se_borraria = {
    ...eventoCorto(app, ev), nombre_calendario: cal.summary,
    ...(ev.recurringEventId ? { instancia_de_serie: true, aviso: "Es una instancia de una serie: se borra solo esta instancia." } : {}),
  };
  if (paso1) return { se_borraria, _borrar: { tipo: "evento", id, version: ev.etag ?? "" } };
  if ((e.ctx.version_vista ?? "") !== (ev.etag ?? "")) throw cambio();
  if (ev.pending) throw new ErrorApi("ID_PENDIENTE", "El evento tiene una escritura en curso que Google todavía no confirmó.");
  if (args.ensayar === true) return { ensayo: true, se_borraria };
  const r = await escrituras(app).borrarEvento(ev, { mantenerSiIncierto: true });
  if (r.resultado === "omitido") throw new ErrorApi("SIN_GOOGLE", `La cuenta del calendario '${cal.summary}' no está conectada.`);
  if (r.resultado === "rechazado") throw rechazo(`Google rechazó eliminar "${ev.summary}": ${r.mensaje}`, r.reintentarEnS);
  if (r.resultado === "incierto") return incierto(r.mensaje, id, listarDia(app, ev.start, { calendarios: [cal.id], texto: ev.summary }));
  return { resultado: "confirmado", ya_borrado: r.yaBorrado === true };
}

async function borrarTarea(e: Entorno, id: string, args: Args): Promise<Salida> {
  const t = exigirTodoist(e.todoist);
  const paso1 = e.ctx.paso === 1;
  let hallada;
  try {
    hallada = await buscarTarea(t, id);
  } catch (err) {
    if (paso1 || !(err instanceof ErrorApi) || err.codigo !== "NO_ENCONTRADO") throw err;
    return { resultado: "confirmado", ya_borrado: true };
  }
  const { tarea, completada } = hallada;
  exigirTareaPruebas(e, tarea.content);
  const version = completada ? "completada" : "activa";
  const se_borraria = tareaCorta(e.app, tarea, false, completada);
  if (paso1) return { se_borraria, _borrar: { tipo: "tarea", id, version } };
  if ((e.ctx.version_vista ?? "") !== version) throw cambio();
  if (args.ensayar === true) return { ensayo: true, se_borraria };
  const r = await t.borrarConClave(tarea, uuidDe(e.ctx.semilla ?? crypto.randomUUID().replace(/-/g, "")));
  if (r.resultado === "confirmado") return { resultado: "confirmado", ya_borrado: false };
  if (r.resultado === "no-existe") return { resultado: "confirmado", ya_borrado: true };
  if (r.resultado === "incierto") return incierto(r.mensaje, id, { herramienta: "sfcal_borrar", argumentos: { tipo: "tarea", id } });
  throw rechazo(`Todoist rechazó eliminar "${tarea.content}": ${r.mensaje}`, r.reintentarEnS);
}
