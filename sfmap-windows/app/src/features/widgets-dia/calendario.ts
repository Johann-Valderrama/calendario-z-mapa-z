import { cap, deja, GDate, isObjetivo, layout, limpiarNota, type CalEvent, type DateKit } from "../dia";
import { selloCabecera, VARA_CALENDARIO_MS, type EstadoDia, type TareaDia } from "../fuentes-dia";
import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { anchoTexto, cortar, envolver, pintarTexto } from "../sensores";
import { conAlfa, parsearColor, rolDe, type Tema } from "../tema";
import { cabeceraWidget, cajaWidget, tareasCerradas, WPAD } from "../widgets-tareas";
import { chipsDeVista } from "./chips";
import { diasDeVista, rotuloVista, vistaCalendarioElegida } from "./vista";

export interface EntradaCalendario {
  dia: EstadoDia;
  kit: DateKit;
  ahora: Date;
}

const BLANCO = "#ffffff";
const t0 = (d: Date) => d.getTime();
const nfc = (s: string) => s.normalize("NFC");
const cmp = (a: string, b: string) => { const x = nfc(a), y = nfc(b); return x < y ? -1 : x > y ? 1 : 0; };

interface Contexto {
  ctx: CanvasRenderingContext2D;
  t: Tema;
  dia: EstadoDia;
  kit: DateKit;
  hoy: Date;
}

export function pintarCuerpoCalendario(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, { dia, kit, ahora }: EntradaCalendario): void {
  const r: Rect = { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) };
  const c: Contexto = { ctx, t, dia, kit, hoy: ahora };
  const vista = vistaCalendarioElegida();
  let y = cabeceraWidget(ctx, t, r.x, r.y, r.width, `calendario · ${cap(kit.monthYear(ahora))}`, selloCabecera(dia.eventos, VARA_CALENDARIO_MS, ahora, kit));
  pintarConmutador(c, e, vista);

  const eventos = dia.eventos.valor ?? [];
  y = bandaAhora(c, r, y, eventos);

  const rejilla = { x: r.x + WPAD, y: y + 10, width: r.width - WPAD * 2, height: r.y + r.height - y - WPAD - 10 };
  if (!(rejilla.height > 80)) return;
  if (dia.eventos.valor === undefined) {
    pintarTexto(ctx, "sin lectura del calendario — no se pinta un día vacío como si fuera un día libre", rejilla.x, rejilla.y + 12,
      { tamano: 19, peso: 600, color: t.pieTexto });
    return;
  }
  if (vista === "mes") rejillaMes(c, rejilla, eventos);
  else rejillaHoras(c, rejilla, eventos, diasDeVista(vista, kit, ahora));
}

function pintarConmutador({ ctx, t }: Contexto, e: Elemento, activa: string): void {
  for (const { vista, caja } of chipsDeVista(e)) {
    const on = vista === activa;
    cajaWidget(ctx, caja.x, caja.y, caja.width, caja.height, 7, on ? t.acento : rolDe(t, "sticky").relleno, on ? null : rolDe(t, "card").trazo.color, 1);
    const rot = rotuloVista(vista);
    const w = anchoTexto(rot, 16, 800, true);
    pintarTexto(ctx, rot, caja.x + caja.width / 2 - w / 2, caja.y + 8, { tamano: 16, peso: 800, color: on ? BLANCO : t.cuerpoTexto, mono: true, espaciado: 0.6 });
  }
}

const vivoNoCancelado = (e: CalEvent) => !e.isAllDay && e.status !== "cancelled";

function bandaAhora({ ctx, t, kit, hoy }: Contexto, r: Rect, y: number, eventos: readonly CalEvent[]): number {
  const deHoy = eventos.filter((e) => kit.isSameDay(e.start, hoy) && vivoNoCancelado(e)).sort((a, b) => t0(a.start) - t0(b.start));
  const ahora = deHoy.find((e) => t0(e.start) <= t0(hoy) && t0(e.end) > t0(hoy));
  const sigue = deHoy.find((e) => t0(e.start) > t0(hoy));
  const caja = { x: r.x + WPAD, y, width: r.width - WPAD * 2, height: 112 };
  cajaWidget(ctx, caja.x, caja.y, caja.width, caja.height, 8, rolDe(t, "sticky").relleno, null);
  cajaWidget(ctx, caja.x, caja.y, 6, caja.height, 3, t.acento);

  const x = caja.x + 20;
  pintarTexto(ctx, "AHORA", x, caja.y + 16, { tamano: 17, peso: 800, color: t.acento, mono: true, espaciado: 1.8 });
  if (ahora) {
    const queda = Math.trunc((t0(ahora.end) - t0(hoy)) / 1000 / 60);
    const cola = queda >= 60 ? `queda ${Math.trunc(queda / 60)}h ${queda % 60}m` : `queda ${queda}m`;
    const anchoCola = anchoTexto(cola, 19, 700, true);
    pintarTexto(ctx, cortar(ahora.summary, caja.width - 110 - anchoCola - 34, 31, 800), x + 88, caja.y + 8, { tamano: 31, peso: 800, color: t.tituloTexto });
    pintarTexto(ctx, cola, caja.x + caja.width - 22 - anchoCola, caja.y + 16, { tamano: 19, peso: 700, color: t.pieTexto, mono: true });
  } else {
    pintarTexto(ctx, "nada agendado en este momento", x + 88, caja.y + 12, { tamano: 26, peso: 600, color: t.pieTexto });
  }
  pintarTexto(ctx, "SIGUE", x, caja.y + 66, { tamano: 17, peso: 800, color: t.pieTexto, mono: true, espaciado: 1.8 });
  if (sigue) {
    pintarTexto(ctx, kit.timeShort(sigue.start), x + 88, caja.y + 62, { tamano: 22, peso: 800, color: t.cuerpoTexto, mono: true });
    pintarTexto(ctx, cortar(sigue.summary, caja.width - 250, 23, 600), x + 88 + anchoTexto("00:00", 22, 800, true) + 16, caja.y + 64,
      { tamano: 23, peso: 600, color: t.cuerpoTexto });
  } else {
    pintarTexto(ctx, "nada más hoy", x + 88, caja.y + 64, { tamano: 23, peso: 600, color: t.pieTexto });
  }
  return caja.y + caja.height + 12;
}

function filoDe({ t, dia }: Contexto, e: CalEvent): string {
  const c = dia.calendarios.find((x) => x.id === e.calendarId);
  const q = c ? parsearColor(c.bgColorHex) : null;
  return q ? c!.bgColorHex : t.acento;
}

const esObjetivo = ({ dia }: Contexto, e: CalEvent): boolean => {
  const c = dia.calendarios.find((x) => x.id === e.calendarId);
  return c ? isObjetivo(c) : false;
};

export function tareasCalendario(tareas: readonly TareaDia[], dia: string, cerradas: ReadonlySet<string>): TareaDia[] {
  return tareas.filter((x) => x.dia === dia && !cerradas.has(x.id))
    .sort((a, b) => cmp(a.hora ?? "", b.hora ?? "") || a.prioridad - b.prioridad || cmp(a.contenido, b.contenido));
}

function linea(ctx: CanvasRenderingContext2D, color: string, ancho: number, x0: number, y0: number, x1: number, y1: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = ancho;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function rejillaHoras(c: Contexto, r: Rect, eventos: readonly CalEvent[], dias: Date[]): void {
  const { ctx, t, kit, hoy, dia } = c;
  const d0 = dias[0], dN = dias[dias.length - 1];
  if (!d0 || !dN) return;
  const finVentana = kit.addDays(dN, 1);
  const visibles = eventos.filter((e) => vivoNoCancelado(e) && !esObjetivo(c, e) && t0(e.end) > t0(d0) && t0(e.start) < t0(finVentana));
  let h0 = 24, h1 = 0;
  for (const e of visibles) {
    h0 = Math.min(h0, Math.floor(kit.minutesIntoDay(e.start) / 60));
    h1 = Math.max(h1, Math.ceil(kit.minutesIntoDay(e.end) / 60));
  }
  if (h0 > h1) { h0 = 5; h1 = 22; }
  h0 = Math.max(0, Math.min(h0, 8));
  h1 = Math.min(24, Math.max(h1, h0 + 8));
  const horas = h1 - h0;

  const gutter = 62;
  const hoyTexto = GDate.formatDay(hoy, kit.zona);
  const tareas = (dia.tareas.valor ?? []).filter((x) => deja(dia.filtro, { frente: x.frenteId, prioridad: x.prioridad, etiquetas: x.etiquetas, dia: x.dia }, hoyTexto));
  const cerradas = tareasCerradas();
  const delDiaT = (d: Date) => tareasCalendario(tareas, GDate.formatDay(d, kit.zona), cerradas);
  const filasTareas = Math.min(3, Math.max(0, ...dias.map((d) => delDiaT(d).length)));
  const altoTareas = filasTareas > 0 ? filasTareas * 27 + 12 : 0;
  const cabDias = 44 + altoTareas;
  const x0 = r.x + gutter;
  const anchoCol = (r.width - gutter) / dias.length;
  const top = r.y + cabDias;
  const alto = r.height - cabDias;
  const porHora = alto / horas;
  const maxX = r.x + r.width;

  dias.forEach((d, i) => {
    const cx = x0 + i * anchoCol;
    const esHoy = kit.isSameDay(d, hoy);
    const dow = kit.weekdayShort(d).replaceAll(".", "");
    const num = kit.dayNum(d);
    const wDow = anchoTexto(dow, 18, 700);
    const wNum = anchoTexto(num, 22, 800);
    const ix = cx + (anchoCol - (wDow + 10 + wNum)) / 2;
    pintarTexto(ctx, dow, ix, r.y + 10, { tamano: 18, peso: 700, color: esHoy ? t.acento : t.pieTexto });
    if (esHoy) cajaWidget(ctx, ix + wDow + 10 - 8, r.y + 5, wNum + 16, 30, 15, t.acento);
    pintarTexto(ctx, num, ix + wDow + 10, r.y + 7, { tamano: 22, peso: 800, color: esHoy ? BLANCO : t.tituloTexto });
    if (esHoy) cajaWidget(ctx, cx, top, anchoCol, alto, 0, conAlfa(t.acento, t.nombre === "oscuro" ? 0.07 : 0.05));
  });

  if (filasTareas > 0) {
    pintarTexto(ctx, "tareas", r.x + 3, r.y + 48, { tamano: 12, peso: 600, color: t.pieTexto });
    dias.forEach((d, i) => {
      const lista = delDiaT(d);
      const cx = x0 + i * anchoCol;
      lista.slice(0, 3).forEach((tarea, j) => {
        const caja = { x: cx + 3, y: r.y + 44 + j * 27, width: anchoCol - 6, height: 24 };
        cajaWidget(ctx, caja.x, caja.y, caja.width, caja.height, 4, conAlfa(t.acento, 0.05), conAlfa(t.acento, 0.4), 1);
        const prefijo = tarea.hora !== null ? `${tarea.hora} · ` : "";
        const extra = j === 2 && lista.length > 3 ? ` (+${lista.length - 3})` : "";
        pintarTexto(ctx, cortar(`○ ${prefijo}${tarea.contenido}${extra}`, caja.width - 10, 12, 600), caja.x + 5, caja.y + 4, { tamano: 12, peso: 600, color: t.tituloTexto });
      });
    });
  }

  for (let k = 0; k <= horas; k++) {
    const y = top + k * porHora;
    linea(ctx, t.reticula, 1, x0, y, maxX, y);
    if (k < horas) pintarTexto(ctx, String(h0 + k).padStart(2, "0"), r.x + 12, y + 4, { tamano: 18, peso: 700, color: t.pieTexto, mono: true });
  }
  for (let i = 0; i <= dias.length; i++) {
    const x = x0 + i * anchoCol;
    linea(ctx, t.reticula, 1, x, top, x, top + alto);
  }

  dias.forEach((d, i) => {
    const finDia = kit.addDays(d, 1);
    const delDia = visibles.filter((e) => t0(e.end) > t0(d) && t0(e.start) < t0(finDia));
    const sitios = layout(delDia.map((e) => ({ id: e.id, start: e.start, end: e.end })));
    const cx = x0 + i * anchoCol;
    for (const e of delDia) {
      const s = t0(e.start) < t0(d) ? 0 : kit.minutesIntoDay(e.start);
      let f = t0(e.end) > t0(finDia) ? 1440 : kit.minutesIntoDay(e.end);
      if (f <= s) f = 1440;
      const yTop = top + (s / 60 - h0) * porHora;
      const yBot = top + (f / 60 - h0) * porHora;
      if (!(yBot > top && yTop < top + alto)) continue;
      const pos = sitios.get(e.id);
      const n = pos?.columnCount ?? 1, col = pos?.column ?? 0;
      const w = (anchoCol - 6) / n;
      const caja = { x: cx + 3 + col * w, y: Math.max(yTop, top) + 1.5, width: w - 3, height: Math.max(Math.min(yBot, top + alto) - Math.max(yTop, top) - 3, 14) };
      bloqueEvento(c, e, caja, caja.height < 46 || anchoCol < 210);
    }
  });

  const i = dias.findIndex((d) => kit.isSameDay(d, hoy));
  if (i >= 0) {
    const y = top + (kit.minutesIntoDay(hoy) / 60 - h0) * porHora;
    if (y > top && y < top + alto) {
      linea(ctx, t.acento, 3, x0, y, maxX, y);
      const cx = x0 + i * anchoCol;
      ctx.fillStyle = t.acento;
      ctx.beginPath();
      ctx.ellipse(cx, y, 7, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      const et = kit.timeShort(hoy);
      const w = anchoTexto(et, 16, 800, true);
      cajaWidget(ctx, r.x + 6, y - 13, w + 14, 26, 6, t.acento);
      pintarTexto(ctx, et, r.x + 13, y - 9, { tamano: 16, peso: 800, color: BLANCO, mono: true });
    }
  }
}

function bloqueEvento(c: Contexto, e: CalEvent, caja: Rect, compacto: boolean): void {
  const { ctx, t, kit, hoy } = c;
  const vivo = t0(e.start) <= t0(hoy) && t0(e.end) > t0(hoy);
  const pasado = t0(e.end) <= t0(hoy);
  const filo = filoDe(c, e);
  const oscuro = t.nombre === "oscuro";
  const alfa = (pasado ? 0.55 : 1) * (oscuro ? 0.3 : 0.45);
  cajaWidget(ctx, caja.x, caja.y, caja.width, caja.height, 6, conAlfa(filo, alfa), vivo ? t.acento : conAlfa(filo, oscuro ? 0.55 : 0.75), vivo ? 3 : 1);
  cajaWidget(ctx, caja.x, caja.y, 5, caja.height, 2.5, pasado ? conAlfa(filo, 0.5) : filo);

  const colTit = pasado ? t.cuerpoTexto : t.tituloTexto;
  const pad = 12;
  const anchoTxt = caja.width - pad - 8;
  if (!(anchoTxt > 30)) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(caja.x + 2, caja.y + 1, caja.width - 4, caja.height - 2);
  ctx.clip();
  const tam = Math.min(compacto ? 14 : 17, Math.max(9, caja.height - 7));
  const cabenLineas = Math.max(1, Math.min(2, Math.trunc((caja.height - 26) / (tam + 3))));
  const filas = envolver(e.summary, anchoTxt, tam, 700, cabenLineas);
  filas.forEach((f, i) => pintarTexto(ctx, f, caja.x + pad, caja.y + 5 + i * (tam + 3), { tamano: tam, peso: 700, color: colTit }));
  const usado = (filas.length - 1) * (tam + 3);
  if (caja.height > tam + 26 + usado) {
    pintarTexto(ctx, `${kit.timeShort(e.start)}–${kit.timeShort(e.end)}`, caja.x + pad, caja.y + tam + 8 + usado, { tamano: 15, peso: 600, color: t.pieTexto, mono: true });
  }
  if (caja.width > 700 && caja.height > 74 + usado) {
    const nota = limpiarNota(e.notes);
    if (nota !== "") {
      const una = nota.split("\n").find((l) => l !== "") ?? nota;
      pintarTexto(ctx, cortar(una, anchoTxt, 17, 500), caja.x + pad, caja.y + tam + 30 + usado, { tamano: 17, peso: 500, color: t.pieTexto });
    }
    if (e.location) {
      pintarTexto(ctx, cortar(`· ${e.location}`, anchoTxt, 15, 500), caja.x + pad, caja.y + tam + 52 + usado, { tamano: 15, peso: 500, color: t.pieTexto, mono: true });
    }
  }
  ctx.restore();
}

function rejillaMes(c: Contexto, r: Rect, eventos: readonly CalEvent[]): void {
  const { ctx, t, kit, hoy } = c;
  const dias = kit.monthGrid(hoy);
  const cabDias = 34;
  const anchoCol = r.width / 7;
  const top = r.y + cabDias;
  const altoFila = (r.height - cabDias) / 6;
  const mesActual = kit.componentes(hoy).month;

  for (let i = 0; i < 7; i++) {
    const dow = kit.weekdayShort(dias[i]).replaceAll(".", "").toUpperCase();
    const w = anchoTexto(dow, 16, 800, true);
    pintarTexto(ctx, dow, r.x + i * anchoCol + (anchoCol - w) / 2, r.y + 6, { tamano: 16, peso: 800, color: t.pieTexto, mono: true, espaciado: 1.4 });
  }
  dias.forEach((d, k) => {
    const celda = { x: r.x + (k % 7) * anchoCol, y: top + Math.floor(k / 7) * altoFila, width: anchoCol, height: altoFila };
    const esHoy = kit.isSameDay(d, hoy);
    const delMes = kit.componentes(d).month === mesActual;
    cajaWidget(ctx, celda.x + 1, celda.y + 1, celda.width - 2, celda.height - 2, 4,
      esHoy ? conAlfa(t.acento, t.nombre === "oscuro" ? 0.12 : 0.08) : null, t.reticula, 1);
    pintarTexto(ctx, kit.dayNum(d), celda.x + 9, celda.y + 5, { tamano: 18, peso: esHoy ? 800 : 600, color: esHoy ? t.acento : delMes ? t.cuerpoTexto : t.reticula });
    const finDia = kit.addDays(d, 1);
    const delDia = eventos.filter((e) => vivoNoCancelado(e) && !esObjetivo(c, e) && t0(e.end) > t0(d) && t0(e.start) < t0(finDia))
      .sort((a, b) => t0(a.start) - t0(b.start));
    const sitio = Math.max(Math.trunc((altoFila - 30) / 22), 0);
    delDia.slice(0, sitio).forEach((e, j) => {
      const y = celda.y + 28 + j * 22;
      cajaWidget(ctx, celda.x + 8, y, 4, 15, 2, filoDe(c, e));
      pintarTexto(ctx, cortar(e.summary, anchoCol - 28, 15, 600), celda.x + 18, y - 1, { tamano: 15, peso: 600, color: delMes ? t.cuerpoTexto : t.pieTexto });
    });
    if (delDia.length > sitio) {
      pintarTexto(ctx, `+${delDia.length - sitio}`, celda.x + 18, celda.y + celda.height - 22, { tamano: 14, peso: 700, color: t.pieTexto, mono: true });
    }
  });
}
