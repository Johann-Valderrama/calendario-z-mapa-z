import { alSoltarQuieto } from "../enlaces";
import type { Lienzo, SesionPagina } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { panelDocumentoDe } from "../panel-documento";
import { markdown } from "./ficha";

export { tiene, markdown, tituloDe } from "./ficha";

const sesiones = new WeakMap<Lienzo, SesionPagina>();

export function abrirFicha(lienzo: Lienzo, e: Elemento): boolean {
  const panel = panelDocumentoDe(lienzo);
  if (!panel?.activos) return false;
  const sesion = sesiones.get(lienzo);
  const pagina = sesion?.id ? sesion.nombre : "Lienzo";
  const nombre = (typeof e.name === "string" ? e.name : undefined) ?? el.etiqueta(e) ?? "Evidencia y decisión";
  return panel.abrirContenido(markdown(e, lienzo.elementos), nombre, `${pagina} · ${el.id(e)}`);
}

export function activarFichaSistema(lienzo: Lienzo, sesion: SesionPagina): () => void {
  sesiones.set(lienzo, sesion);
  const quitar = alSoltarQuieto(lienzo, (l) => {
    const id = l.seleccion.lista[0];
    const e = id !== undefined ? l.porId(id) : undefined;
    if (e && el.tipo(e) === "connector" && e.relation !== undefined) abrirFicha(l, e);
  });
  const alEvento = (ev: Event) => {
    const id = (ev as CustomEvent<{ id?: unknown }>).detail?.id;
    const e = typeof id === "string" ? lienzo.porId(id) : undefined;
    if (e) abrirFicha(lienzo, e);
  };
  window.addEventListener("sfmap:ver-evidencia", alEvento);
  return () => { quitar(); window.removeEventListener("sfmap:ver-evidencia", alEvento); sesiones.delete(lienzo); };
}
