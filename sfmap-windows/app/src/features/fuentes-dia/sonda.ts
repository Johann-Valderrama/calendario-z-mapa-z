import { bloquesDeHoy, crearDateKit, dayNumber, GDate, habitosTodos, TOTAL_DIAS, zonaDelSistema, type DateKit } from "../dia";
import { leerHabitos } from "./archivos";
import { leerEventos } from "./calendario";
import { primeros, sello, ventana } from "./estado";
import { servicioTauri } from "./servicio";
import { leerTareas } from "./tareas";
import type { Servicio } from "./tipos";

const dia = (kit: DateKit, d: Date): string => GDate.formatDay(d, kit.zona);

export async function sondaDia(srv: Servicio, kit: DateKit, ahora: () => Date): Promise<string[]> {
  const l: string[] = [];
  const [desde, hasta] = ventana(kit, ahora());
  l.push(`── ventana pedida: ${dia(kit, desde)} → ${dia(kit, hasta)}`);

  const { lectura: ev, calendarios } = await leerEventos(srv, kit, ahora, desde, hasta);
  l.push("", "── CALENDARIO (Google directo, tokens de Calendario Z)");
  const { cuentas, ocultos } = await srv.cuentas().catch(() => ({ cuentas: [] as string[], ocultos: 0 }));
  l.push(`   cuentas: ${cuentas.join(", ")}`);
  l.push(`   calendarios visibles: ${calendarios.length}  ·  ocultos en Calendario Z: ${ocultos}`);
  if (ev.valor !== undefined) {
    l.push(`   eventos en ventana: ${ev.valor.length}   última lectura: ${sello(ev.alDia, kit) ?? "—"}`);
    const hoy = ev.valor.filter((e) => kit.isSameDay(e.start, ahora()) && !e.isAllDay);
    l.push(`   HOY (${hoy.length}):`);
    for (const x of hoy.slice(0, 12)) l.push(`     ${kit.timeShort(x.start)}–${kit.timeShort(x.end)}  ${x.summary}`);
  } else l.push(`   SIN DATO: ${ev.fallo ?? "?"}`);

  l.push("", "── MONK MODE (derivado del núcleo compartido con Calendario Z)");
  l.push(`   día ${dayNumber(kit, ahora())} de ${TOTAL_DIAS}`);
  const bloques = bloquesDeHoy(kit, (ev.valor ?? []).filter((e) => kit.isSameDay(e.start, ahora())), ahora());
  l.push(`   bloques de hoy: ${bloques.length}`);
  for (const b of bloques.slice(0, 10)) l.push(`     ${b.hora}  ${b.titulo}`);
  const hb = await leerHabitos(srv, kit, ahora, ahora());
  if (hb.valor !== undefined) {
    const hechos = habitosTodos.filter((h) => hb.valor?.marcas[h.clave] === "hecho").length;
    l.push(`   hábitos: ${hechos}/${habitosTodos.length}   archivo escrito: ${hb.valor.escritoEn ? kit.timeShort(hb.valor.escritoEn) : "—"}`);
  } else l.push(`   hábitos SIN DATO: ${hb.fallo ?? "?"}`);

  const tk = await leerTareas(srv, ahora);
  l.push("", "── TAREAS (Todoist API v1)");
  if (tk.valor !== undefined) {
    const hoyISO = dia(kit, ahora());
    const vencidas = tk.valor.filter((t) => t.dia !== null && t.dia < hoyISO);
    const hoy = tk.valor.filter((t) => t.dia === hoyISO);
    l.push(`   total activas: ${tk.valor.length}  ·  vencidas: ${vencidas.length}  ·  hoy: ${hoy.length}  ·  sin fecha: ${tk.valor.filter((t) => t.dia === null).length}`);
    for (const x of [...vencidas, ...hoy].slice(0, 8)) l.push(`     [p${x.prioridad}] ${primeros(x.contenido, 56)}  · ${x.frente ?? "—"}  · ${x.dia ?? "sin fecha"}`);
  } else l.push(`   SIN DATO: ${tk.fallo ?? "?"}`);
  return l;
}

export async function ejecutarSondaDia(): Promise<{ lineas: string[]; errores: string[] }> {
  return { lineas: await sondaDia(servicioTauri, crearDateKit(zonaDelSistema()), () => new Date()), errores: [] };
}
