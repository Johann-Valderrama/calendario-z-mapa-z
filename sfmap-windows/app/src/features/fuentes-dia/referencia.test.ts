/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import {
  bloquesDeHoy, cargarFiltro, claveDeBloque, crearDateKit, crearPeticion, dayNumber, deja, limpiarNota, masDias, pasosDeBloque, protocolo, rutina,
  splitDelDia, vistaDeWidget, vistaVigente, type CalEvent, type FiltroTareas,
} from "../dia";
import { aCalEvent, leerHabitos, ventana, type Servicio } from "./index";

interface Caso { id: string; op: string; [k: string]: any }

const dir = resolve(__dirname, "../dia/datos-ejemplo");
const casos: Caso[] = JSON.parse(readFileSync(resolve(dir, "casos.json"), "utf8")).casos;
const hayEsperado = existsSync(resolve(dir, "esperado.json"));
const esperado: { id: string; r: unknown }[] = hayEsperado ? JSON.parse(readFileSync(resolve(dir, "esperado.json"), "utf8")).resultados : [];
const kit = crearDateKit("America/Bogota");
const fecha = (x: number) => new Date(x * 1000);
const seg = (d: Date) => d.getTime() / 1000;
const nulo = <T>(x: T | null | undefined) => x ?? null;

const filtroDe = (o: any): FiltroTareas => ({ frentes: new Set(o.frentes), prioridades: new Set(o.prioridades), etiquetas: new Set(o.etiquetas), horizonte: o.horizonte });
const ordenado = <T>(s: ReadonlySet<T>) => [...s].sort((a: any, b: any) => (a < b ? -1 : a > b ? 1 : 0));

async function evaluar(c: Caso): Promise<unknown> {
  switch (c.op) {
    case "masDias": return masDias(c.iso, c.n);
    case "deja": return deja(filtroDe(c.filtro), { frente: c.frente, prioridad: c.prioridad, etiquetas: c.etiquetas, dia: c.dia }, c.hoy);
    case "cargarFiltro": {
      const f = cargarFiltro(c.texto);
      return { frentes: ordenado(f.frentes), prioridades: ordenado(f.prioridades), etiquetas: ordenado(f.etiquetas), horizonte: f.horizonte };
    }
    case "claveDeBloque": return nulo(claveDeBloque(c.titulo));
    case "protocolo": return protocolo(c.titulo);
    case "pasosDeBloque": return pasosDeBloque(c.titulo, fecha(c.t), kit);
    case "splitDelDia": return splitDelDia(fecha(c.t), kit);
    case "dayNumber": return dayNumber(kit, fecha(c.t));
    case "rutina": return rutina(kit, fecha(c.t)).map((b) => ({ desde: b.desde, hasta: b.hasta, hora: b.hora, titulo: b.titulo, nota: b.nota, estrella: b.estrella }));
    case "limpiarNota": return limpiarNota(c.raw);
    case "bloquesDeHoy": {
      const evs: CalEvent[] = c.eventos.map((e: any) => ({
        id: e.id, calendarId: "c", accountId: "a", summary: e.summary, start: fecha(e.start), end: fecha(e.end), isAllDay: e.isAllDay, status: e.status,
        notes: e.notes ?? undefined, pending: false,
      }));
      return bloquesDeHoy(kit, evs, fecha(c.t)).map((b) => ({ id: b.id, desde: b.desde, hasta: b.hasta, hora: b.hora, titulo: b.titulo, nota: b.nota, estrella: b.estrella }));
    }
    case "consumir": return nulo(vistaVigente(c.texto, fecha(c.ahora)));
    case "pedir": {
      const o = JSON.parse(crearPeticion(c.vista, new Date()));
      const cerca = Math.abs(Date.now() / 1000 - 978307200 - o.cuando) < 5;
      return { vista: o.vista, claves: Object.keys(o).sort(), cuandoCercano: cerca };
    }
    case "vistaDeWidget": return nulo(vistaDeWidget(c.tipo));
    case "habitos": {
      const srv = { archivo: async () => (c.texto === null ? { ruta: "~/.sfcal/habitos.json", estado: "ausente", texto: null, mtimeMs: null } : { ruta: "~/.sfcal/habitos.json", estado: "ok", texto: c.texto, mtimeMs: 1 }) } as unknown as Servicio;
      const l = await leerHabitos(srv, kit, () => new Date(), fecha(c.t));
      return l.valor ? { marcas: l.valor.marcas, fallo: null } : { marcas: null, fallo: l.fallo ?? null };
    }
    case "toCalEvent": {
      return aCalEvent(JSON.parse(c.evento), "c", "a", kit);
    }
    case "ventana": return ventana(kit, fecha(c.t)).map(seg);
    default: throw new Error(`op desconocida ${c.op}`);
  }
}

function normalizarEvento(e: CalEvent | null): unknown {
  if (e === null) return null;
  return {
    id: e.id, summary: e.summary, start: seg(e.start), end: seg(e.end), isAllDay: e.isAllDay, status: e.status, notes: nulo(e.notes), location: nulo(e.location),
    etag: nulo(e.etag), recurringEventId: nulo(e.recurringEventId), updated: e.updated ? seg(e.updated) : null,
  };
}

function igual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && igual((a as any)[k], (b as any)[k]));
  }
  return a === b;
}

test.skipIf(!hayEsperado)("los nucleos Dia y las fuentes dan lo mismo que el Swift del original en cada caso", async () => {
  expect(esperado.length).toBe(casos.length);
  const difs: string[] = [];
  const porOp: Record<string, number> = {};
  for (let i = 0; i < casos.length; i++) {
    const c = casos[i];
    expect(esperado[i].id).toBe(c.id);
    const esp = esperado[i].r;
    if (c.op === "toCalEvent" && esp === "decode-falla") {
      porOp.toCalEventDecodeFalla = (porOp.toCalEventDecodeFalla ?? 0) + 1;
      continue;
    }
    const obtenido = c.op === "toCalEvent" ? normalizarEvento(await evaluar(c) as CalEvent | null) : await evaluar(c);
    porOp[c.op] = (porOp[c.op] ?? 0) + 1;
    if (!igual(obtenido, esp)) difs.push(`${c.id} ${JSON.stringify(c).slice(0, 300)} esperado=${JSON.stringify(esp)} obtenido=${JSON.stringify(obtenido)}`);
  }
  console.log(`referencia Dia: ${casos.length} casos, ${difs.length} diferencias`, JSON.stringify(porOp));
  expect(difs.slice(0, 8)).toEqual([]);
});
