import { invoke } from "@tauri-apps/api/core";
import { pintorDe, registrarGesto, registrarPintor, type Lienzo, type Pintor, type SesionPagina } from "../lienzo";
import { lateralDe } from "../lateral";
import { el, type Json } from "../modelo";
import { ponerGanchos } from "../seleccion";
import { marcaDe, pintarMarcaDestino } from "../sensores";
import { temaDe } from "../tema";
import { abrirApp } from "../conexion-sfcal";
import { vistaCalendarioElegida, vistaSfcal } from "../widgets-dia";
import { leerEnlace, ligaDe, permiteEnlace } from "./destino";
import { gestoEnlaces } from "./gesto";
import { irA, type Puertas } from "./navegar";
import { alSoltarQuieto } from "./quieto";

export { leerEnlace, permiteEnlace, esVideo, centroMarca, radioMarca, enMarca, type Destino } from "./destino";
export { irA, type Puertas } from "./navegar";
export { alSoltarQuieto } from "./quieto";

export interface PuertaDocumentos { activos(): boolean; abrir(ruta: string): void }
const puertasDocumentos = new WeakMap<Lienzo, PuertaDocumentos>();
export function registrarDocumentos(lienzo: Lienzo, puerta: PuertaDocumentos): () => void {
  puertasDocumentos.set(lienzo, puerta);
  return () => { if (puertasDocumentos.get(lienzo) === puerta) puertasDocumentos.delete(lienzo); };
}
const documentosActivos = (l: Lienzo) => puertasDocumentos.get(l)?.activos() ?? false;

export function destinoDeWidget(liga: string, tipo: Json | undefined): string {
  if (tipo === "calendario") return `app:sfcal?vista=${vistaSfcal(vistaCalendarioElegida())}`;
  if (tipo === "monk") return "app:sfcal?vista=monkMode";
  if (tipo === "tareas") return "app:sfcal?vista=tasks";
  return liga;
}

const abrirUrl = (url: string) => invoke<void>("plugin:argumentos|abrir_url", { url });

const decir = (texto: string, error: boolean) =>
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "enlaces" } }));

function puertasDe(lienzo: Lienzo, sesion: SesionPagina): Puertas {
  return {
    abrirDocumento: (ruta) => { const d = puertasDocumentos.get(lienzo); if (d?.activos()) d.abrir(ruta); },
    paginaActual: () => sesion.id,
    existePagina: (id) => lateralDe(lienzo)?.paginas.some((p) => p.id === id) ?? true,
    abrirPagina: async (id) => {
      const lat = lateralDe(lienzo);
      if (lat) return lat.abrirPagina(id);
      await sesion.abrir(id);
      return true;
    },
    existeElemento: (id) => lienzo.porId(id) !== undefined,
    enfocar: (id) => lienzo.encuadrar([id]),
    abrirUrl,
    abrirApp: async (nombre, vista) => { await abrirApp(nombre, vista, { abrirUrl, decir }); },
    decir,
  };
}

const envueltos = new WeakSet<Pintor>();
function conSello(tipo: string): () => void {
  const p = pintorDe(tipo);
  if (!p || envueltos.has(p)) return () => undefined;
  const envuelto: Pintor = {
    ...p,
    pintar(ctx, e, info) {
      p.pintar(ctx, e, info);
      pintarMarcaDestino(ctx, e, marcaDe(leerEnlace(ligaDe(e))), info.zoom, temaDe(info.tema));
    },
  };
  envueltos.add(envuelto);
  return registrarPintor(tipo, envuelto);
}

export function irAEnlace(lienzo: Lienzo, sesion: SesionPagina, liga: string): Promise<void> {
  return irA(liga, puertasDe(lienzo, sesion));
}

export function activarEnlaces(lienzo: Lienzo, sesion: SesionPagina): () => void {
  const puertas = puertasDe(lienzo, sesion);
  const abrir = (_l: Lienzo, liga: string) => { void irA(liga, puertas); };
  const alDestino = (ev: Event) => {
    const liga = (ev as CustomEvent<{ link?: unknown }>).detail?.link;
    if (typeof liga === "string") void irA(liga, puertas);
  };
  window.addEventListener("sfmap:abrir-destino", alDestino);
  Object.assign(window, { __sfmapEnlaces: { puertas, irA: (liga: string) => irA(liga, puertas) } });
  const permite = (liga: string | undefined) => permiteEnlace(liga, documentosActivos(lienzo));
  const quitar = [
    registrarGesto(gestoEnlaces(abrir, permite)),
    ponerGanchos(lienzo, { permiteEnlace: permite, abrirEnlace: abrir }),
    conSello("shape"),
    conSello("image"),
    alSoltarQuieto(lienzo, (l) => {
      const id = l.seleccion.lista[0];
      const e = id !== undefined ? l.porId(id) : undefined;
      const liga = e ? ligaDe(e) : undefined;
      if (!e || !liga || el.rol(e) !== "widget" || e.openOnClick === true || !permite(liga)) return;
      const w = e.widget;
      const tipo = typeof w === "object" && w !== null && !Array.isArray(w) ? w.tipo : undefined;
      void irA(destinoDeWidget(liga, tipo), puertas);
    }),
  ];
  return () => {
    window.removeEventListener("sfmap:abrir-destino", alDestino);
    for (const q of quitar) q();
  };
}
