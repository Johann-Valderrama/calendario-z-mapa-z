import { deja, GDate, type DateKit } from "../dia";
import { selloCabecera, VARA_TAREAS_MS, type EstadoDia } from "../fuentes-dia";
import type { Rect } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { cortar, pintarTexto } from "../sensores";
import { rolDe, type Tema } from "../tema";
import {
  backlogAbierto, grupos, hechosAbiertos, registrarControles, tituloVista, vistaElegida, VISTAS, type Control,
} from "../vistas-tareas";
import { cabeceraWidget, cajaWidget, marcoWidget, WPAD } from "./base";
import { reiniciarCasillas, tareasCerradas } from "./casillas";
import { pintarFilaTarea } from "./fila";

const PREFIJO_CURSO = "Curso N4 Business OS:";
const TITULO_CURSO = "Preparar contenido del curso N4 Business OS";

export interface EntradaTareas {
  dia: EstadoDia;
  kit: DateKit;
  ahora: Date;
}

export function pintarWidgetTareas(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, entrada: EntradaTareas): void {
  marcoWidget(ctx, e, () => pintarCuerpoTareas(ctx, el.id(e), { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) }, t, entrada));
}

export function pintarCuerpoTareas(ctx: CanvasRenderingContext2D, idWidget: string, r: Rect, t: Tema, { dia, kit, ahora }: EntradaTareas): void {
  const casillas = reiniciarCasillas(idWidget);
  const controles: Control[] = [];
  registrarControles(idWidget, controles);
  const pad = WPAD;
  const vista = vistaElegida();
  let y = cabeceraWidget(ctx, t, r.x, r.y, r.width, "tareas · vía Todoist", selloCabecera(dia.tareas, VARA_TAREAS_MS, ahora, kit));
  const activo = (v: string) => v === vista;
  VISTAS.forEach((v, i) => {
    const b = { x: r.x + pad + i * 105, y, width: 95, height: 32 };
    controles.push({ id: v, caja: b });
    cajaWidget(ctx, b.x, b.y, b.width, b.height, 6, activo(v) ? t.acento : rolDe(t, "card").relleno, t.reticula);
    pintarTexto(ctx, tituloVista(v), b.x + 15, b.y + 6, { tamano: 17, peso: 700, color: activo(v) ? "#ffffff" : t.tituloTexto });
  });
  y += 52;
  const todas = dia.tareas.valor;
  if (todas === undefined) return;

  const hoy = GDate.formatDay(ahora, kit.zona);
  const tareas = todas.filter((x) => deja(dia.filtro, { frente: x.frenteId, prioridad: x.prioridad, etiquetas: x.etiquetas, dia: x.dia }, hoy));
  const ocultas = todas.length - tareas.length;
  if (ocultas > 0) {
    pintarTexto(ctx, `Filtro de Calendario Z · ${ocultas} ocultas`, r.x + pad, y, { tamano: 14, peso: 600, color: t.pieTexto });
    y += 28;
  }
  const soloBacklog = vista === "todo" && backlogAbierto();
  const lista = soloBacklog ? [] : grupos(tareas, hoy, vista, tareasCerradas());
  const fila = vista === "todo" ? 62 : 82;
  const total = lista.reduce((a, g) => a + g[1].length, 0);
  const fondo = r.y + r.height - pad - 90;
  let pintadas = 0;
  for (const [nombre, tareasDelGrupo] of lista) {
    if (tareasDelGrupo.length === 0) continue;
    if (!(y + fila + 26 < fondo)) break;
    pintarTexto(ctx, `${nombre.toUpperCase()} · ${tareasDelGrupo.length}`, r.x + pad, y, { tamano: 16, peso: 800, color: t.acento });
    y += 26;
    for (const tarea of tareasDelGrupo) {
      if (!(y + fila <= fondo)) break;
      const titulada = tarea.contenido.startsWith(PREFIJO_CURSO) ? { ...tarea, contenido: TITULO_CURSO } : tarea;
      casillas.push({ id: tarea.id, caja: pintarFilaTarea(ctx, t, kit, titulada, { x: r.x + pad, y, width: r.width - 2 * pad, height: fila }, nombre.startsWith("Vencidas")) });
      y += fila;
      pintadas += 1;
    }
    y += 6;
  }
  if (total === 0 && !soloBacklog) {
    pintarTexto(ctx, vista === "hoy" ? "Sin tareas pendientes para hoy." : "Sin tareas en este horizonte.", r.x + pad, y, { tamano: 19, peso: 600, color: t.tituloTexto });
    y += 40;
  }
  if (pintadas < total) {
    pintarTexto(ctx, `${total - pintadas} más · abrir lista completa en Calendario Z`, r.x + pad, y, { tamano: 14, peso: 600, color: t.pieTexto });
    y += 30;
  }
  const ancho = r.width - 2 * pad;
  const pliegue = (id: string, rotulo: string, abierto: boolean) => {
    const b = { x: r.x + pad, y: Math.min(y, fondo), width: ancho, height: 30 };
    controles.push({ id, caja: b });
    pintarTexto(ctx, `${abierto ? "▾" : "▸"} ${rotulo}`, b.x, b.y, { tamano: 16, peso: 700, color: t.pieTexto });
    y = b.y + b.height + 8;
  };
  const renglones = (textos: string[]) => {
    for (const s of textos) {
      if (!(y + 27 < r.y + r.height - pad)) break;
      pintarTexto(ctx, cortar(s, ancho, 15, 500), r.x + pad, y, { tamano: 15, peso: 500, color: t.cuerpoTexto });
      y += 27;
    }
  };
  if (vista === "todo") {
    const back = tareas.filter((x) => x.dia === null);
    pliegue("backlog", `Backlog · ${back.length}`, backlogAbierto());
    if (backlogAbierto()) renglones(back.map((x) => x.contenido));
  } else if (vista === "hoy") {
    const hechos = (dia.completadas.valor ?? []).filter((x) => x.dia === hoy);
    pliegue("hechos", `Hecho hoy · ${dia.completadas.valor === undefined ? "sin lectura" : hechos.length}`, hechosAbiertos());
    if (hechosAbiertos()) renglones(hechos.map((x) => `✓ ${x.contenido}`));
  }
}
