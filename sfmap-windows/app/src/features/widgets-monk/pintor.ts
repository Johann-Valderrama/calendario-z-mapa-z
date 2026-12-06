import { fin as finDelReto, habitosTodos, isObjetivo, limpiarNota, MonkMode, nivelObjetivo, type CalEvent, type DateKit } from "../dia";
import { selloCabecera, VARA_CALENDARIO_MS, type EstadoDia } from "../fuentes-dia";
import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { anchoTexto, cortar, pintarTexto } from "../sensores";
import { conAlfa, rolDe, type Tema } from "../tema";
import { cabeceraWidget, cajaWidget, WPAD } from "../widgets-tareas";

export interface EntradaMonk {
  dia: EstadoDia;
  kit: DateKit;
  ahora: Date;
}

const pad = WPAD;

export function pintarCuerpoMonk(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, { dia, kit, ahora }: EntradaMonk): void {
  const r: Rect = { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) };
  const maxX = r.x + r.width, maxY = r.y + r.height;
  const hoy = ahora;
  const n = MonkMode.dayNumber(kit, hoy);
  const quedan = MonkMode.totalDays - n;
  const oro = t.tintes["ambar"]?.filo ?? t.acento;
  const oscuro = t.nombre === "oscuro";

  let y = cabeceraWidget(ctx, t, r.x, r.y, r.width, "monk mode", selloCabecera(dia.eventos, VARA_CALENDARIO_MS, hoy, kit));

  const sN = `${n}`;
  const wN = anchoTexto(sN, 62, 800, false);
  pintarTexto(ctx, "DÍA", r.x + pad, y + 20, { tamano: 20, peso: 800, color: t.pieTexto, mono: true, espaciado: 2 });
  pintarTexto(ctx, sN, r.x + pad + 54, y - 2, { tamano: 62, peso: 800, color: oro });
  pintarTexto(ctx, `de ${MonkMode.totalDays}`, r.x + pad + 54 + wN + 12, y + 30, { tamano: 20, peso: 700, color: t.pieTexto, mono: true });
  const cola = `quedan ${quedan} · termina ${kit.dayMonth(finDelReto(kit))}`;
  const wc = anchoTexto(cola, 17, 600, true);
  pintarTexto(ctx, cola, maxX - pad - wc, y + 30, { tamano: 17, peso: 600, color: t.pieTexto, mono: true });
  y += 76;
  const barra = { x: r.x + pad, y, width: r.width - pad * 2, height: 12 };
  cajaWidget(ctx, barra.x, barra.y, barra.width, barra.height, 6, rolDe(t, "sticky").relleno);
  const frac = Math.max(0, Math.min(1, n / MonkMode.totalDays));
  cajaWidget(ctx, barra.x, barra.y, barra.width * frac, barra.height, 6, oro);
  y += 34;

  y = seccionRotulo(ctx, t, r, y, "el objetivo del día");
  const inicioHoy = kit.startOfDay(hoy);
  const finHoy = kit.addDays(inicioHoy, 1);
  const calendario = (ev: CalEvent) => dia.calendarios.find((c) => c.id === ev.calendarId);
  const objetivos = (dia.eventos.valor ?? []).filter((ev) => {
    const c = calendario(ev);
    if (!c) return false;
    return isObjetivo(c) && nivelObjetivo(c) === "DÍA" && ev.start.getTime() < finHoy.getTime() && ev.end.getTime() > inicioHoy.getTime();
  });
  const cajaObj = { x: r.x + pad, y, width: r.width - pad * 2, height: 76 };
  cajaWidget(ctx, cajaObj.x, cajaObj.y, cajaObj.width, cajaObj.height, 8, conAlfa(oro, oscuro ? 0.12 : 0.20), conAlfa(oro, oscuro ? 0.55 : 0.95), oscuro ? 1.5 : 2.5);
  estrella(ctx, cajaObj.x + 24, cajaObj.y + 26, 11, oro);
  const o = objetivos[0];
  if (o) {
    pintarTexto(ctx, cortar(o.summary, cajaObj.width - 66, 23, 800), cajaObj.x + 44, cajaObj.y + 14, { tamano: 23, peso: 800, color: t.tituloTexto });
    const nota = limpiarNota(o.notes);
    if (nota !== "") {
      pintarTexto(ctx, cortar(nota, cajaObj.width - 66, 17, 500), cajaObj.x + 44, cajaObj.y + 44, { tamano: 17, peso: 500, color: t.pieTexto });
    }
  } else {
    pintarTexto(ctx, "Sin objetivo firmado para hoy", cajaObj.x + 44, cajaObj.y + 14, { tamano: 23, peso: 800, color: t.tituloTexto });
    pintarTexto(ctx, "Un día sin objetivo se gasta solo. Díctamelo y lo agendo.", cajaObj.x + 44, cajaObj.y + 44, { tamano: 17, peso: 500, color: t.pieTexto });
  }
  y = cajaObj.y + cajaObj.height + 20;

  const esObjetivo = (ev: CalEvent) => { const c = calendario(ev); return c ? isObjetivo(c) : false; };
  const bloques = MonkMode.bloquesDeHoy(kit, (dia.eventos.valor ?? []).filter((ev) => kit.isSameDay(ev.start, hoy) && !esObjetivo(ev)), hoy);
  y = seccionRotulo(ctx, t, r, y, "la rutina · hoy");
  const m = kit.minutesIntoDay(hoy);
  const nBloques = Math.max(bloques.length, 1);
  const pideRutina = nBloques * 38;
  const pideHab = habitosTodos.length * 30 + 34;
  const hay = maxY - pad - y;
  const ajuste = Math.min(1, hay / Math.max(1, pideRutina + pideHab));
  const hHab = pideHab * ajuste;
  const hFila = Math.max(20, Math.min(46, (pideRutina * ajuste) / nBloques));
  const apagado = conAlfa(t.pieTexto, 0.5);
  for (const [i, b] of bloques.entries()) {
    const fy = y + i * hFila;
    if (!(fy + hFila <= maxY - pad - hHab)) break;
    const vivo = b.desde <= m && b.hasta > m;
    const pasado = b.hasta <= m;
    if (vivo) {
      cajaWidget(ctx, r.x + pad - 6, fy - 2, r.width - pad * 2 + 12, hFila, 6, conAlfa(t.acento, oscuro ? 0.16 : 0.10));
      cajaWidget(ctx, r.x + pad - 6, fy - 2, 4, hFila, 2, t.acento);
    }
    const col = vivo ? t.tituloTexto : pasado ? apagado : t.cuerpoTexto;
    pintarTexto(ctx, b.hora, r.x + pad + 6, fy + 6, { tamano: 16, peso: 700, color: pasado ? apagado : t.pieTexto, mono: true });
    const wh = 118;
    const peso = vivo ? 800 : 600;
    pintarTexto(ctx, cortar(b.titulo, r.width - pad * 2 - wh - 12, 19, peso), r.x + pad + wh, fy + 4, { tamano: 19, peso, color: col });
  }
  y += bloques.length * hFila + 18;

  const hab = dia.habitos.valor;
  const total = habitosTodos.length;
  const hechos = hab ? habitosTodos.filter((h) => hab.marcas[h.clave] === "hecho").length : null;
  y = seccionRotulo(ctx, t, r, y, "los hábitos · hoy", hechos === null ? "sin registro" : `${hechos}/${total}`);
  const hFilaHab = Math.max(19, Math.min(34, (maxY - pad - y) / total));
  const rojo = t.tintes["rojo"];
  for (const [i, h] of habitosTodos.entries()) {
    const fy = y + i * hFilaHab;
    if (!(fy + hFilaHab <= maxY - pad)) break;
    const lado = Math.min(20, hFilaHab - 8);
    const celda = { x: r.x + pad, y: fy + (hFilaHab - lado) / 2 - 2, width: lado, height: lado };
    const cx = celda.x + lado / 2, cy = celda.y + lado / 2;
    const marca = hab?.marcas[h.clave];
    if (marca === "hecho") {
      cajaWidget(ctx, celda.x, celda.y, lado, lado, 4, oro);
      palomita(ctx, { x: cx - 6, y: cy - 5, width: 12, height: 11 }, oscuro ? "#000000" : "#ffffff");
    } else if (marca === "fallado") {
      cajaWidget(ctx, celda.x, celda.y, lado, lado, 4, null, rojo?.filo ?? null, 2);
      equis(ctx, { x: celda.x + 5, y: celda.y + 5, width: lado - 10, height: lado - 10 }, rojo?.etiqueta ?? "#ff0000");
    } else {
      const sinArchivo = hab === undefined;
      cajaWidget(ctx, celda.x, celda.y, lado, lado, 4, null, sinArchivo ? t.reticula : rolDe(t, "card").trazo.color, sinArchivo ? 1 : 1.5);
      if (sinArchivo) {
        ctx.strokeStyle = t.reticula;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy);
        ctx.lineTo(cx + 5, cy);
        ctx.stroke();
      }
    }
    let tx = celda.x + lado + 12;
    if (h.estrella) { estrella(ctx, tx + 6, cy, 6.5, oro); tx += 19; }
    const peso = h.estrella ? 700 : 600;
    pintarTexto(ctx, cortar(h.nombre, maxX - pad - tx, 18, peso), tx, fy + (hFilaHab - 22) / 2,
      { tamano: 18, peso, color: marca === "hecho" ? t.tituloTexto : t.cuerpoTexto });
  }
  if (hab === undefined) {
    pintarTexto(ctx, "sin registro en esta máquina · ~/.sfcal/habitos.json", r.x + pad, y + hFilaHab * total + 6,
      { tamano: 14, peso: 600, color: t.pieTexto, mono: true });
  }
}

function seccionRotulo(ctx: CanvasRenderingContext2D, t: Tema, r: Rect, y: number, texto: string, derecha?: string): number {
  pintarTexto(ctx, texto.toUpperCase(), r.x + pad, y, { tamano: 15, peso: 800, color: t.pieTexto, mono: true, espaciado: 1.8 });
  if (derecha !== undefined) {
    const w = anchoTexto(derecha, 15, 800, true);
    pintarTexto(ctx, derecha, r.x + r.width - pad - w, y, { tamano: 15, peso: 800, color: t.cuerpoTexto, mono: true });
  }
  return y + 26;
}

function estrella(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? rad : rad * 0.44;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function trazoRedondo(ctx: CanvasRenderingContext2D, color: string, grosor: number, dibujar: () => void): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.lineCap = "round";
  ctx.setLineDash([]);
  ctx.beginPath();
  dibujar();
  ctx.stroke();
  ctx.lineCap = "butt";
}

function palomita(ctx: CanvasRenderingContext2D, r: Rect, color: string): void {
  trazoRedondo(ctx, color, 3, () => {
    ctx.moveTo(r.x, r.y + r.height / 2);
    ctx.lineTo(r.x + r.width * 0.36, r.y + r.height);
    ctx.lineTo(r.x + r.width, r.y);
  });
}

function equis(ctx: CanvasRenderingContext2D, r: Rect, color: string): void {
  trazoRedondo(ctx, color, 2.5, () => {
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + r.width, r.y + r.height);
    ctx.moveTo(r.x + r.width, r.y);
    ctx.lineTo(r.x, r.y + r.height);
  });
}
