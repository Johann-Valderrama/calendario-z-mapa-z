import { sfcalBorrar } from "./borrar";
import { sfcalCambiar } from "./cambiar";
import { buscarTarea, exigirTodoist, type Args, type Entorno, type Salida } from "./comun";
import { sfcalCrearEvento, sfcalCrearTarea } from "./crear";
import { ErrorApi } from "./errores";
import { sfcalEstado } from "./estado";
import { sfcalListar } from "./listar";
import { validar } from "./validar";

async function version(e: Entorno, args: Args): Promise<Salida> {
  const id = args.id as string;
  if (args.tipo === "evento") {
    const ev = e.app.tienda.event(id);
    if (!ev) throw new ErrorApi("NO_ENCONTRADO", `No hay ningún evento con id ${id}.`);
    return { version: ev.etag ?? "" };
  }
  const { completada } = await buscarTarea(exigirTodoist(e.todoist), id);
  return { version: completada ? "completada" : "activa" };
}

const HERRAMIENTAS: Record<string, (e: Entorno, args: Args) => Salida | Promise<Salida>> = {
  sfcal_estado: (e) => sfcalEstado(e),
  sfcal_listar: sfcalListar,
  sfcal_crear_evento: sfcalCrearEvento,
  sfcal_crear_tarea: sfcalCrearTarea,
  sfcal_cambiar: sfcalCambiar,
  sfcal_borrar: sfcalBorrar,
  _version: version,
};

export type Respuesta = { ok: Salida } | { error: Record<string, unknown> };

export async function atender(e: Omit<Entorno, "ctx">, herramienta: string, args: Args, ctx: Entorno["ctx"]): Promise<Respuesta> {
  try {
    validar(herramienta, args);
    const fn = HERRAMIENTAS[herramienta];
    if (!fn) throw new ErrorApi("PARAMETRO_DESCONOCIDO", `La herramienta ${herramienta} no existe.`, "Usa una de las herramientas de tools/list.");
    return { ok: await fn({ ...e, ctx }, args) };
  } catch (err) {
    if (err instanceof ErrorApi) return err.aJson();
    console.error("[sfcal] la API local falló:", err);
    return new ErrorApi("ERROR_INTERNO", `Calendario Z falló al atender la llamada (no es un problema de tus argumentos): ${err instanceof Error ? err.message : String(err)}`).aJson();
  }
}
