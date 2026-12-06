import type { DateKit } from "../dia";
import type { EstadoDia } from "../fuentes-dia";
import { el, type Elemento } from "../modelo";
import { pintarTexto } from "../sensores";
import type { Tema } from "../tema";
import { marcoWidget, pintarCuerpoTareas, WPAD } from "../widgets-tareas";
import { pintarCuerpoCalendario } from "./calendario";
import { tipoWidget } from "./chips";

export interface EntradaDia {
  dia: EstadoDia;
  kit: DateKit;
  ahora: Date;
}

export type PintorWidget = (ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, entrada: EntradaDia) => void;

const CONOCIDOS = new Set(["calendario", "monk", "tareas", "trofeo"]);
const pintores = new Map<string, PintorWidget>([
  ["calendario", pintarCuerpoCalendario],
  ["tareas", (ctx, e, t, entrada) => pintarCuerpoTareas(ctx, el.id(e), { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) }, t, entrada)],
]);

export function registrarPintorWidget(tipo: string, p: PintorWidget): () => void {
  const previo = pintores.get(tipo);
  pintores.set(tipo, p);
  return () => {
    if (pintores.get(tipo) !== p) return;
    if (previo) pintores.set(tipo, previo); else pintores.delete(tipo);
  };
}

export function pintarWidget(ctx: CanvasRenderingContext2D, e: Elemento, t: Tema, entrada: EntradaDia): void {
  const tipo = tipoWidget(e);
  if (tipo === null) return;
  marcoWidget(ctx, e, () => {
    const p = pintores.get(tipo);
    if (p) p(ctx, e, t, entrada);
    else if (!CONOCIDOS.has(tipo)) {
      pintarTexto(ctx, `widget desconocido: ${tipo}`, el.x(e) + WPAD, el.y(e) + WPAD, { tamano: 22, peso: 700, color: t.pieTexto, mono: true });
    }
  });
}
