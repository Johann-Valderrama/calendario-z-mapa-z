import { el } from "../modelo";
import { registrarAtajo, registrarGesto, type Lienzo } from "../lienzo";
import { apagarHover, ponerGanchos } from "../seleccion";
import { EditorTexto } from "./editor";
import { medidorTexto } from "./medidor";
import { configEditor, editable, escribir, remaquetar } from "./texto";

export {
  escribir, remaquetar, textoEditable, configEditor, decidirEnter, esTarjeta, editable, estiloDe, parteLigada, alineacionDe,
  EDITABLES, type MedidorTexto, type ConfigEditor,
} from "./texto";
export { HistorialTexto, claseDe, type EstadoTexto } from "./historial";

export { medidorTexto, altoNatural } from "./medidor";

const editores = new WeakMap<Lienzo, EditorTexto>();

export const editorAbierto = (l: Lienzo): string | null => editores.get(l)?.id ?? null;

export function cerrarEditor(l: Lienzo, guardar: boolean): void {
  editores.get(l)?.cerrar(guardar);
}

export function abrirEditor(l: Lienzo, id: string): void {
  const e = l.porId(id);
  if (!e || !editable(e)) return;
  cerrarEditor(l, true);
  const ed = new EditorTexto(l, e, configEditor(e), ({ guardar, texto }) => {
    if (editores.get(l) === ed) editores.delete(l);
    l.ponerEditando(null);
    l.canvas.focus({ preventScroll: true });
    if (!guardar) return;
    l.editar("escribir", (els) => {
      const i = els.findIndex((x) => el.id(x) === id);
      if (i < 0) return [...els];
      const out = [...els];
      out[i] = escribir(els[i], texto, medidorTexto);
      return out;
    });
  });
  editores.set(l, ed);
  l.ponerEditando(id);
  apagarHover(l);
  ed.enfocar();
  queueMicrotask(() => { if (editores.get(l) === ed && document.activeElement === l.canvas) ed.enfocar(); });
}

export function activarEditorTexto(lienzo: Lienzo): () => void {
  const quitar = [
    ponerGanchos(lienzo, {
      editarTexto: (l, id) => abrirEditor(l, id),
      remaquetar: (e) => remaquetar(e, medidorTexto),
    }),
    registrarGesto({
      id: "editor-texto:cerrar", prioridad: 10000,
      pulsar: (_ev, l) => { cerrarEditor(l, true); return null; },
    }),
    registrarAtajo({
      id: "editor-texto:intro", combo: "Enter", prioridad: 400, repetir: false,
      cuando: (l) => !l.seleccion.vacia,
      accion: (ev, l) => { if (ev.codigo === "NumpadEnter") return false; abrirEditor(l, l.seleccion.lista[0]); },
    }),
    lienzo.registrarDeshacerDeFoco({
      activo: () => editores.has(lienzo),
      deshacer: () => editores.get(lienzo)?.deshacer(),
      rehacer: () => editores.get(lienzo)?.rehacer(),
    }),
    lienzo.on("camara", () => editores.get(lienzo)?.actualizarCamara()),
    lienzo.on("cuadro", () => { const ed = editores.get(lienzo); if (ed?.temaCambio()) ed.actualizarTema(); }),
    lienzo.on("pagina", (recarga) => { if (!recarga) cerrarEditor(lienzo, false); }),
    lienzo.on("documento", () => { const id = editorAbierto(lienzo); if (id && !lienzo.porId(id)) cerrarEditor(lienzo, false); }),
  ];
  return () => { cerrarEditor(lienzo, false); for (const q of quitar) q(); };
}
