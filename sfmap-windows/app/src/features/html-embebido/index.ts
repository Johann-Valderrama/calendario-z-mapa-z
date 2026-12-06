import {
  pintorDe, registrarAtajo, registrarGesto, registrarPintor, type InfoPintado, type Lienzo, type Pintor,
} from "../lienzo";
import { abrirHtml, capturarHtml, type DocResuelto } from "../documentos";
import { el, type Elemento } from "../modelo";
import { portatilDe } from "../portatil";
import { temaDe } from "../tema";
import { aplicarVariables } from "../barra-contextual";
import { cajaDe, elegirEmbed, enVista, ligaDesdeHtml, marco, rutaEmbed, type Vista } from "./geometria";
import { gestoActivar, gestoTocar } from "./gesto";
import { VistaEmbed, type LecturaHtml, type MensajeHtml } from "./vista";
import { pintarPrevia, VistasPrevias } from "./vista-previa";

export { ANCHO_LOGICO, CABECERA, marco, elegirEmbed, ligaDesdeHtml, rutaEmbed } from "./geometria";
export type { LecturaHtml } from "./vista";

export interface ControlHtml {
  vista: VistaEmbed;
  previas: VistasPrevias;
  actualizar(preferido?: string): void;
  activar(id: string): void;
  leerEstado(completado: (r: LecturaHtml) => void): void;
}

const controles = new WeakMap<Lienzo, ControlHtml>();
export const htmlEmbebidoDe = (l: Lienzo): ControlHtml | undefined => controles.get(l);

function vistaDe(l: Lienzo): Vista {
  const c = l.camara;
  return { x: c.x, y: c.y, zoom: c.zoom, ancho: c.ancho, alto: c.alto };
}

function partesUrl(url: string | null): { origen: string; token: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return { origen: `${u.protocol}//${u.host}`, token: u.pathname.split("/")[1] ?? "" };
  } catch { return null; }
}

const carpetaDe = (relativa: string) => (relativa.includes("/") ? relativa.slice(0, relativa.lastIndexOf("/")) : "");

export function activarHtmlEmbebido(lienzo: Lienzo, abrir: (ruta: string) => Promise<DocResuelto> = abrirHtml): () => void {
  const enfocarLienzo = () => lienzo.canvas.focus();
  const previas = new VistasPrevias(() => lienzo.redibujar());
  const vista = new VistaEmbed({
    abrir, alCambiar: () => lienzo.redibujar(), alSalirModo: enfocarLienzo, destino: lienzo.canvas,
    capturar: capturarHtml, alFoto: (ruta, png) => previas.guardarCaptura(ruta, png),
  });
  lienzo.contenedor.appendChild(vista.raiz);

  const actualizar = (preferido?: string) => {
    const v = vistaDe(lienzo);
    const e = elegirEmbed(lienzo.elementos, v, vista.elementoID, preferido);
    if (!e) { if (vista.visible) vista.ocultar(); else vista.desactivar(); return; }
    const m = marco(cajaDe(e), v);
    const rc = lienzo.canvas.getBoundingClientRect(), rr = lienzo.contenedor.getBoundingClientRect();
    vista.colocar(e, m, { x: rc.left - rr.left, y: rc.top - rr.top }, enVista(m, v));
  };
  const activar = (id: string) => {
    actualizar(id);
    if (vista.elementoID !== id) return;
    vista.activar();
  };
  const control: ControlHtml = { vista, previas, actualizar, activar, leerEstado: (c) => vista.leerEstado(c) };
  controles.set(lienzo, control);

  const tema = () => {
    const t = temaDe(lienzo.tema);
    aplicarVariables(vista.raiz, t);
    vista.ponerTema(t.nombre);
  };
  tema();

  const alMensaje = (ev: MessageEvent) => {
    if (ev.source !== vista.web.contentWindow || typeof ev.data !== "object" || ev.data === null || ev.data.sfmapHtml !== 1) return;
    const m = ev.data as MensajeHtml;
    if (m.tipo === "liga" && typeof m.href === "string") {
      const p = partesUrl(vista.doc?.url ?? null);
      const liga = p && vista.doc ? ligaDesdeHtml(m.href, p.origen, p.token, carpetaDe(vista.doc.relativa)) : null;
      if (liga) window.dispatchEvent(new CustomEvent("sfmap:abrir-destino", { detail: { id: vista.elementoID, link: liga } }));
      return;
    }
    vista.recibir(m, enfocarLienzo);
  };
  window.addEventListener("message", alMensaje);

  const cubierto = (e: Elemento, info: InfoPintado) => !info.exportando && vista.visible && vista.elementoID === el.id(e)
    && vista.estado === "listo";
  const base = pintorDe("embed");
  const envuelto: Pintor | null = base ? {
    ...base,
    pintar(ctx, e, info) {
      if (cubierto(e, info)) return;
      base.pintar(ctx, e, info);
      const ruta = rutaEmbed(e);
      const imagen = ruta === undefined ? undefined : previas.imagen(ruta);
      if (imagen) pintarPrevia(ctx, e, imagen, temaDe(info.tema).reticula);
    },
  } : null;

  const portatil = portatilDe(lienzo);
  if (portatil) {
    const exportar = portatil.exportarPng.bind(portatil);
    portatil.exportarPng = async (op) => {
      await previas.esperar(lienzo.elementos.flatMap((e) => rutaEmbed(e) ?? []));
      return exportar(op);
    };
  }

  const quitar = [
    envuelto ? registrarPintor("embed", envuelto) : () => undefined,
    registrarGesto(gestoTocar(() => vista.desactivar())),
    registrarGesto(gestoActivar((_l, id) => activar(id))),
    registrarAtajo({
      id: "html-embebido:escapar", combo: "Escape", prioridad: 1100,
      cuando: () => vista.interactivo,
      accion: () => { vista.escapar(enfocarLienzo); return true; },
    }),
    lienzo.on("cuadro", () => actualizar()),
    lienzo.on("tema", tema),
  ];
  Object.assign(window, { __sfmapHtml: control });
  actualizar();
  return () => {
    window.removeEventListener("message", alMensaje);
    for (const q of quitar) q();
    vista.raiz.remove();
    controles.delete(lienzo);
  };
}
