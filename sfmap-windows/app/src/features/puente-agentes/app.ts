import { crearMedidor, primitivasCanvas, type MedidorBarra } from "../barra-contextual";
import * as biblioteca from "../biblioteca";
import { borrar, medidorCanvas } from "../edicion";
import { editable, editorAbierto, escribir, medidorTexto, remaquetar, textoEditable } from "../editor-texto";
import { markdown } from "../ficha-sistema";
import { guardadoDe } from "../guardado";
import { htmlEmbebidoDe } from "../html-embebido";
import { lateralDe } from "../lateral";
import { cajaVisual, MARGENES_UI, unionDe, type Lienzo, type SesionPagina } from "../lienzo";
import { centrarSeleccionar } from "../linea-comandos";
import { el, type Documento, type Elemento } from "../modelo";
import { clasificarFalloNube, modoActual } from "../nube";
import { panelDocumentoDe } from "../panel-documento";
import { elegirVista, esVista } from "../vistas-tareas";
import { pintarPaginaFija } from "../foto";
import { limitesPagina } from "../render-pagina";
import { temaPorNombre } from "../tema";
import type { Camara, FalloGuardado, Foto, Marco, PaginaLeida, Ventana, Vista } from "./api";
import type { Motivo } from "./errores";
import type { PuertasOrden } from "./orden";

const ZOOM_MIN_AL_CENTRAR = 0.5;

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function enfocar(lienzo: Lienzo, id: string): boolean {
  if (!lienzo.porId(id)) return false;
  const e = lienzo.porId(id)!;
  lienzo.seleccion.poner([id]);
  lienzo.camara.encuadrar(cajaVisual(e), MARGENES_UI);
  lienzo.seleccion.limpiar();
  lienzo.redibujar();
  return true;
}

export function abrirFichaComoOriginal(lienzo: Lienzo, sesion: SesionPagina, e: Elemento): void {
  const panel = panelDocumentoDe(lienzo);
  if (!panel?.activos) return;
  const nombre = (typeof e.name === "string" ? e.name : undefined) ?? el.etiqueta(e) ?? "Evidencia y decisión";
  panel.abrirContenido(markdown(e, lienzo.elementos), nombre, `${sesion.id ? sesion.nombre : "Lienzo"} · ${el.id(e)}`);
}

export interface Botones { apretados(): boolean }

export function seguirBotones(): Botones & { quitar(): void } {
  let b = 0;
  const alPuntero = (e: PointerEvent) => { b = e.buttons; };
  const alSalir = () => { b = 0; };
  for (const t of ["pointerdown", "pointerup", "pointercancel"] as const) window.addEventListener(t, alPuntero, true);
  window.addEventListener("blur", alSalir);
  return {
    apretados: () => b !== 0,
    quitar: () => {
      for (const t of ["pointerdown", "pointerup", "pointercancel"] as const) window.removeEventListener(t, alPuntero, true);
      window.removeEventListener("blur", alSalir);
    },
  };
}

export function puertasOrden(lienzo: Lienzo, sesion: SesionPagina, centrarPendiente: { id: string | undefined }): PuertasOrden {
  return {
    actual: () => sesion.id,
    ponerCentrarPendiente: (id) => { centrarPendiente.id = id; },
    abrir: (id) => lateralDe(lienzo)?.abrirPagina(id) ?? sesion.abrir(id).then(() => true, () => false),
    centrar: (id) => centrarSeleccionar(lienzo, id),
    doc: (ruta) => { void panelDocumentoDe(lienzo)?.abrirDoc(ruta); },
    enfocar: (id) => enfocar(lienzo, id),
    vistaTareas: (v) => { if (esVista(v)) { elegirVista(v); lienzo.redibujar(); } },
    zoom: (z) => { lienzo.camara.poner({ zoom: z }); lienzo.redibujar(); },
    ficha: (id) => { const e = lienzo.porId(id); if (e) abrirFichaComoOriginal(lienzo, sesion, e); },
    embed: (id) => { panelDocumentoDe(lienzo)?.cerrar(); htmlEmbebidoDe(lienzo)?.activar(id); },
  };
}

function falloDe(e: unknown): { tipo: FalloGuardado; aviso: string; reintentarEnS?: number } {
  const nube = clasificarFalloNube(e);
  if (nube?.tipo === "rechazo" || nube?.tipo === "incierto") return { tipo: nube.tipo, aviso: nube.aviso };
  if (nube?.tipo === "limite") return { tipo: "limite", aviso: nube.aviso, reintentarEnS: nube.reintentarEnS };
  const codigo = e instanceof biblioteca.ErrorBiblioteca ? e.codigo : (e as { codigo?: string } | null)?.codigo;
  const aviso = e instanceof Error ? e.message : String((e as { mensaje?: unknown } | null)?.mensaje ?? e);
  if (codigo === "conflicto") return { tipo: "conflicto", aviso };
  if (codigo === "solo_lectura") return { tipo: "solo_lectura", aviso };
  return { tipo: "otro", aviso };
}

export function ventanaDeLaApp(lienzo: Lienzo, sesion: SesionPagina, arranque: { listo: boolean; promesa: Promise<unknown> }, botones: Botones): Ventana {
  const camara = (): Camara => ({ x: lienzo.camara.x, y: lienzo.camara.y, zoom: lienzo.camara.zoom });
  let medidorBarra: MedidorBarra | undefined;
  return {
    arrancado: () => arranque.listo,
    esperarArranque: (ms) => Promise.race([arranque.promesa.then(() => true, () => false), dormir(ms).then(() => arranque.listo)]),
    modo: () => modoActual().tipo,
    rutas: () => biblioteca.rutas(),
    abierta: () => (sesion.id ? { id: sesion.id, nombre: sesion.nombre, version: sesion.version, sucio: sesion.sucio } : null),
    elementos: () => lienzo.elementos,
    seleccion: () => lienzo.seleccion.conjunto,
    ocupacion(cambia, crear): Motivo | null {
      if (!sesion.id) return null;
      if (editorAbierto(lienzo) !== null || lienzo.hayGesto || botones.apretados()) return "editando";
      if (!cambia && !crear) return null;
      const g = guardadoDe(lienzo);
      if (g?.estado === "error") return "sin_guardar";
      if (sesion.sucio || sesion.guardando || g?.enVuelo) return "guardando";
      return null;
    },
    listar: () => biblioteca.listar(),
    leerPagina: (id) => biblioteca.abrir(id),
    guardarPagina: (id, v, doc) => biblioteca.guardar(id, v, doc),
    falloDe,
    simular(v: Vista, cambia: PaginaLeida | null) {
      const c = lienzo.camara.clonar();
      let els: readonly Elemento[] = lienzo.elementos;
      let sel = cambia ? [] : [...lienzo.seleccion.conjunto];
      if (cambia) {
        els = Array.isArray(cambia.documento.elements) ? (cambia.documento.elements as Elemento[]) : [];
        const cam = (cambia.documento as Documento).camera as { x?: unknown; y?: unknown; zoom?: unknown } | undefined;
        if (cam && typeof cam.x === "number" && typeof cam.y === "number" && typeof cam.zoom === "number") c.poner({ x: cam.x, y: cam.y, zoom: cam.zoom });
        else { const r = unionDe(els.map((e) => cajaVisual(e))); if (r) c.encuadrar(r); }
      }
      const porId = (id: string) => els.find((e) => el.id(e) === id);
      const ec = v.centrar !== undefined ? porId(v.centrar) : undefined;
      if (ec) {
        const k = cajaVisual(ec);
        sel = [v.centrar!];
        c.poner({ x: k.x + k.width / 2, y: k.y + k.height / 2, zoom: Math.max(ZOOM_MIN_AL_CENTRAR, c.zoom) });
      }
      const ef = v.enfocar !== undefined ? porId(v.enfocar) : undefined;
      if (ef) { c.encuadrar(cajaVisual(ef)); sel = []; }
      if (v.zoom !== undefined) c.poner({ zoom: v.zoom });
      return { camara: { x: c.x, y: c.y, zoom: c.zoom }, seleccion: sel };
    },
    abrirEnVentana: (id) => lateralDe(lienzo)?.abrirPagina(id) ?? sesion.abrir(id).then(() => true, () => false),
    aplicarVista(v) {
      if (v.centrar !== undefined) centrarSeleccionar(lienzo, v.centrar);
      if (v.enfocar !== undefined) enfocar(lienzo, v.enfocar);
      if (v.zoom !== undefined) { lienzo.camara.poner({ zoom: v.zoom }); lienzo.redibujar(); }
    },
    camara,
    agregarEnVentana(nuevos) { lienzo.editar("crear", (els) => [...els, ...nuevos]); },
    quitarEnVentana(ids) { lienzo.editar("quitar", (els) => els.filter((e) => !ids.has(el.id(e)))); },
    reemplazarEnVentana(nuevos) {
      const porId = new Map(nuevos.map((e) => [el.id(e), e]));
      lienzo.editar("cambiar", (els) => els.map((e) => porId.get(el.id(e)) ?? e));
    },
    borrarEnVentana(ids) { lienzo.editar("eliminar", (els) => borrar(els, ids)); },
    escritor: {
      escribir: (e, texto) => escribir(e, texto, medidorTexto),
      remaquetar: (e) => remaquetar(e, medidorTexto),
      textoDe: textoEditable,
      admiteTexto: editable,
      get medidorEstilo() { return (medidorBarra ??= crearMedidor(primitivasCanvas())); },
    },
    async guardarVentana() {
      const g = guardadoDe(lienzo);
      if (g) return (await g.guardarAhora()) ? null : sesion.ultimoError ?? new Error("no se guardó");
      try { await sesion.guardar(); return null; } catch (e) { return e; }
    },
    async recargarTrasChoque(sigueIgual) { await guardadoDe(lienzo)?.recargarTrasChoqueDelAgente(sigueIgual); },
    zSiguiente: () => lienzo.zSiguiente,
    medidor: medidorCanvas,
    dormir,
    rasterizarSvg,
    foto,
  };
}

const TOPE_FOTO = 700_000;

async function foto(els: readonly Elemento[], pedido: Marco | null, ladoMax: number, oscuro: boolean): Promise<Foto | null> {
  const marco = pedido ?? limitesPagina(els);
  if (!marco) return null;
  let escala = Math.min(2, ladoMax / Math.max(marco.width, marco.height));
  for (let intento = 0; ; intento++) {
    const ancho = Math.max(1, Math.ceil(marco.width * escala)), alto = Math.max(1, Math.ceil(marco.height * escala));
    const c = await pintarPaginaFija(els, {
      ancho, alto, centroX: marco.x + marco.width / 2, centroY: marco.y + marco.height / 2, zoom: escala,
      tema: oscuro ? temaPorNombre("oscuro") : undefined,
    });
    const datos = c.toDataURL("image/png").slice("data:image/png;base64,".length);
    if (datos.length <= TOPE_FOTO || intento >= 4) return { datos, marco, ancho, alto, escala: Math.round(escala * 1000) / 1000 };
    escala *= 0.6;
  }
}

// El formato solo admite imágenes raster con firma (revisarImagen), así que un SVG entra dibujado a PNG, al doble para que se vea nítido.
async function rasterizarSvg(svg: string, n: { width: number; height: number }): Promise<string> {
  const escala = Math.min(2, 2048 / Math.max(n.width, n.height));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(n.width * escala));
  c.height = Math.max(1, Math.round(n.height * escala));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
