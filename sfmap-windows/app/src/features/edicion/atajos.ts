import type { Atajo, Lienzo } from "../lienzo";
import {
  agruparSeleccion, alternarCandadoSeleccion, deshacer, desagruparSeleccion, duplicarSeleccion, ordenarSeleccion,
  rehacer, seleccionarTodo,
} from "./acciones";
import type { MenuContextual } from "./menu";
import type { ModoRecorte } from "./modo-recorte";
import { borrarSeleccion, copiar, cortar, pegar } from "./portapapeles";

function enCampoPropio(ev: Parameters<Atajo["accion"]>[0], l: Lienzo): boolean {
  if (!ev.enCampo) return true;
  const t = ev.original?.target;
  return t instanceof Node && l.contenedor.contains(t);
}

export function atajosEdicion(l: Lienzo, modo: ModoRecorte, menu: MenuContextual): Atajo[] {
  const a = (id: string, combo: string | string[], prioridad: number, accion: Atajo["accion"], extra: Partial<Atajo> = {}): Atajo =>
    ({ id: `edicion:${id}`, combo, prioridad, accion, ...extra });
  return [
    a("deshacer", "Ctrl+Z", 500, (ev) => { if (!enCampoPropio(ev, l)) return false; deshacer(l); }, { enCampos: true }),
    a("rehacer", "Ctrl+Shift+Z", 500, (ev) => { if (!enCampoPropio(ev, l)) return false; rehacer(l); }, { enCampos: true }),
    a("seleccionar-todo", "Ctrl+A", 500, () => { seleccionarTodo(l); }),
    a("duplicar", "Ctrl+D", 500, () => { duplicarSeleccion(l); }),
    a("recortar", "Ctrl+K", 500, () => { modo.iniciar(); }),
    a("agrupar", "Ctrl+G", 500, () => { agruparSeleccion(l); }),
    a("desagrupar", "Ctrl+Shift+G", 500, () => { desagruparSeleccion(l); }),
    a("copiar", "Ctrl+C", 500, () => { void copiar(l); }),
    a("cortar", "Ctrl+X", 500, () => { void cortar(l); }),
    a("pegar", "Ctrl+V", 500, (ev) => { if (ev.original?.isTrusted) return false; void pegar(l); }),
    a("candado", "Ctrl+Shift+L", 500, () => { alternarCandadoSeleccion(l); }),
    a("al-frente", "Ctrl+Shift+]", 500, () => { ordenarSeleccion(l, "alFrente"); }),
    a("adelante", "Ctrl+]", 500, () => { ordenarSeleccion(l, "adelante"); }),
    a("al-fondo", "Ctrl+Shift+[", 500, () => { ordenarSeleccion(l, "alFondo"); }),
    a("atras", "Ctrl+[", 500, () => { ordenarSeleccion(l, "atras"); }),
    a("borrar", ["Delete", "Backspace"], 400, () => { borrarSeleccion(l); }),
    a("menu-escape", "Escape", 950, () => { menu.cerrar(); }, { cuando: () => menu.abierto }),
  ];
}
