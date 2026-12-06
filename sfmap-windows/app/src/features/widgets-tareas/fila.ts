import { GDate, type DateKit } from "../dia";
import type { TareaDia } from "../fuentes-dia";
import type { Rect } from "../lienzo";
import { anchoTexto, cortar, envolver, pintarTexto } from "../sensores";
import { rolDe, type Tema } from "../tema";
import { cajaWidget } from "./base";
import { LADO_CASILLA } from "./casillas";

export function pintarFilaTarea(ctx: CanvasRenderingContext2D, t: Tema, kit: DateKit, tarea: TareaDia, r: Rect, urgente: boolean): Rect {
  const pad = 4;
  const casilla = { x: r.x, y: r.y + 4, width: LADO_CASILLA, height: LADO_CASILLA };
  const rojo = t.tintes["rojo"];
  cajaWidget(ctx, casilla.x, casilla.y, casilla.width, casilla.height, 5, null, urgente ? (rojo?.filo ?? t.pieTexto) : rolDe(t, "card").trazo.color, 1.5);

  let x = r.x + LADO_CASILLA + 12;
  if (tarea.prioridad <= 2) {
    const et = `p${tarea.prioridad}`;
    const w = anchoTexto(et, 15, 800, true) + 14;
    const tinte = tarea.prioridad === 1 ? (rojo ?? t.tintes["neutro"]) : t.tintes["ambar"];
    cajaWidget(ctx, x, r.y + 3, w, 23, 4, tinte.relleno);
    pintarTexto(ctx, et, x + 7, r.y + 6, { tamano: 15, peso: 800, color: tinte.etiqueta, mono: true });
    x += w + 10;
  }
  const peso = urgente ? 800 : 600;
  const lineas = envolver(tarea.contenido, r.x + r.width - x, 20, peso, r.height >= 76 ? 2 : 1);
  lineas.forEach((l, i) => pintarTexto(ctx, l, x, r.y + pad + i * 24, { tamano: 20, peso, color: t.tituloTexto }));

  const pie: string[] = [];
  if (tarea.frente !== null) pie.push(tarea.frente);
  const fecha = tarea.dia === null ? null : GDate.parse(tarea.dia, kit.zona);
  if (fecha !== null) {
    const et = kit.dayMonth(fecha);
    pie.push(urgente ? `venció ${et}` : et);
  }
  if (tarea.hora !== null) pie.push(tarea.hora);
  if (pie.length > 0) {
    pintarTexto(ctx, cortar(pie.join(" · "), r.width, 16, 600, true), r.x + LADO_CASILLA + 12, r.y + pad + lineas.length * 24 + 5, {
      tamano: 16, peso: 600, color: urgente ? (rojo?.etiqueta ?? t.pieTexto) : t.pieTexto, mono: true,
    });
  }
  return casilla;
}
