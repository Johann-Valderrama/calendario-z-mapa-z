import { registrarAtajo, renderizarAImagen, aPng, type Lienzo, type SesionPagina } from "../lienzo";
import * as biblioteca from "../biblioteca";
import { cerrarEditor } from "../editor-texto";
import { guardadoDe } from "../guardado";
import { lateralDe, confirmar } from "../lateral";
import { ErrorSfmap } from "../modelo";
import * as nativo from "./nativo";
import { Portatil, type Puertas } from "./portatil";
import { ESCALA_PNG, MARGEN_PNG, NO_SE_INCLUYE } from "./reglas";

export { Portatil, type Puertas, type ResultadoImportar } from "./portatil";
export {
  cajaPng, cabePng, nombreDescarga, tituloDescarga, avisoDescarga, mensajeImportar, incrustarImagenes,
  MARGEN_PNG, ESCALA_PNG, type CajaPng,
} from "./reglas";

const controladores = new WeakMap<Lienzo, Portatil>();
export const portatilDe = (l: Lienzo): Portatil | undefined => controladores.get(l);

const ESPERA_IMPORTAR_MS = 10_000;

function decir(texto: string, error: boolean): void {
  window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto, error, manejado: false, origen: "portatil" } }));
}

function bytesABase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

async function incrustar(src: string): Promise<string> {
  if (!/^https?:\/\//i.test(src)) throw new ErrorSfmap(NO_SE_INCLUYE);
  let bmp: ImageBitmap;
  try {
    const r = await fetch(src);
    if (r.status !== 200) throw new Error(String(r.status));
    bmp = await createImageBitmap(await r.blob());
  } catch {
    throw new ErrorSfmap("No se pudo incluir una imagen remota");
  }
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext("2d")!.drawImage(bmp, 0, 0);
  bmp.close();
  return "data:image/png;base64," + bytesABase64(new Uint8Array(await (await aPng(c)).arrayBuffer()));
}

export function activarPortatil(lienzo: Lienzo, sesion: SesionPagina): () => void {
  const nombreActual = (): string => {
    const id = sesion.id;
    return (id && lateralDe(lienzo)?.paginas.find((p) => p.id === id)?.nombre) || sesion.nombre || "lienzo";
  };
  const puertas: Puertas = {
    elegirAbrir: nativo.elegirAbrir,
    elegirGuardar: nativo.elegirGuardar,
    leer: nativo.leer,
    escribir: nativo.escribir,
    revelar: nativo.revelar,
    decir,
    alertar: (texto) => {
      const capa = lateralDe(lienzo)?.vista.modal;
      if (!capa) return;
      void confirmar(capa, {
        titulo: "No se pudo completar", cuerpo: texto, testid: "dialogo-portatil",
        botones: [{ texto: "Aceptar", valor: "ok" }], alCancelar: "ok",
      });
    },
    cerrarEditor: () => cerrarEditor(lienzo, true),
    esperarGuardado: async () => {
      const g = guardadoDe(lienzo);
      if (g) return g.esperarGuardado(ESPERA_IMPORTAR_MS);
      if (sesion.sucio) await sesion.guardar();
      return !sesion.sucio;
    },
    crearYAbrir: async (nombre, documento) => {
      const p = await biblioteca.crear(nombre, null, documento);
      window.dispatchEvent(new CustomEvent("sfmap:biblioteca-cambio"));
      const lat = lateralDe(lienzo);
      if (lat) {
        await lat.refrescar(true);
        if (!(await lat.abrirPagina(p.id, { sinGuardar: true }))) throw new Error(`Se importó «${nombre}», pero no se pudo abrir`);
      } else {
        await sesion.abrir(p.id);
      }
      return p.id;
    },
    encuadrar: () => lienzo.encuadrar(lienzo.elementos.map((e) => String(e.id))),
    paginaActual: () => (sesion.id ? { nombre: nombreActual(), documento: lienzo.documento } : null),
    elementos: () => lienzo.elementos,
    renderPng: async (els, escala = ESCALA_PNG) => {
      const r = await renderizarAImagen(els, { escala, margen: MARGEN_PNG, tema: lienzo.tema });
      return new Uint8Array(await (await aPng(r.canvas)).arrayBuffer());
    },
    incrustar,
  };
  const portatil = new Portatil(puertas);
  controladores.set(lienzo, portatil);
  Object.assign(window, { __sfmapPortatil: portatil });

  const quitar: Array<() => void> = [
    registrarAtajo({
      id: "portatil:importar", combo: "Ctrl+I", prioridad: 700, enCampos: true, repetir: false,
      accion: () => { void portatil.importar(); },
    }),
    registrarAtajo({
      id: "portatil:exportar-png", combo: "Ctrl+E", prioridad: 700, enCampos: true, repetir: false,
      accion: () => { void portatil.exportarPng(); },
    }),
  ];

  let destruido = false;
  if (nativo.enTauri()) {
    const atender = async () => {
      if (destruido) return;
      const rutas = await nativo.pendientes().catch(() => [] as string[]);
      if (rutas.length) await portatil.importar(rutas[0]);
    };
    queueMicrotask(() => {
      const listo = (window as unknown as { __sfmap?: { listo?: Promise<unknown> } }).__sfmap?.listo;
      void Promise.resolve(listo).catch(() => undefined).then(async () => {
        const q = await nativo.alLlegarArchivos(() => { void atender(); }).catch(() => null);
        if (q) { if (destruido) q(); else quitar.push(q); }
        await atender();
      });
    });
  }

  return () => {
    destruido = true;
    for (const q of quitar) q();
    controladores.delete(lienzo);
  };
}
