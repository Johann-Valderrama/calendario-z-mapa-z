import type { Lienzo, SesionPagina } from "../lienzo";
import { centrarSeleccionar, leerLineaComandos } from "../linea-comandos";
import { modoActual } from "../nube";
import { ApiPuente, isoSinMilis } from "./api";
import { puertasOrden, seguirBotones, ventanaDeLaApp } from "./app";
import { PublicadorDocumento } from "./documento";
import { aplicarOrden, interpretarOrden } from "./orden";
import { resumen } from "./resumen";
import * as tauri from "./tauri";

export { ApiPuente, type Ventana, type Ctx } from "./api";
export { interpretarOrden, aplicarOrden, acotarZoomOrden, type Orden, type PuertasOrden } from "./orden";
export { resumen, corto } from "./resumen";
export { validar, HERRAMIENTAS, VERSION_CONTRATO } from "./validar";
export { idsDerivados, parteDeClave } from "./fabricar";

const LATIDO_MS = 1000;

const iguales = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));

export function activarPuenteAgentes(lienzo: Lienzo, sesion: SesionPagina, listo: () => Promise<unknown>): () => void {
  if (!tauri.hayTauri()) return () => undefined;
  const quitar: (() => void)[] = [];
  const arranque = { listo: false, promesa: Promise.resolve(listo()).then(() => { arranque.listo = true; }) };
  const botones = seguirBotones();
  quitar.push(botones.quitar);

  if (!leerLineaComandos().utileria) {
    const api = new ApiPuente(ventanaDeLaApp(lienzo, sesion, arranque, botones));
    void tauri.escucharPeticiones((p) => {
      void api.atender(p.herramienta, p.args, p.ctx).then((r) => tauri.apiResponder(p.id, r));
    }).then((dejar) => { quitar.push(dejar); return tauri.apiIniciar(); }).catch((e) => console.warn("[sfmap-puente] API:", e));
  }

  const pendiente: { id: string | undefined } = { id: undefined };
  quitar.push(lienzo.on("pagina", (recarga) => {
    if (recarga || pendiente.id === undefined) return;
    const c = pendiente.id;
    pendiente.id = undefined;
    queueMicrotask(() => centrarSeleccionar(lienzo, c));
  }));
  const puertas = puertasOrden(lienzo, sesion, pendiente);
  const publicador = new PublicadorDocumento(lienzo, () => sesion.id, (d) => { void tauri.escribirDocumento(d).catch(() => undefined); });
  quitar.push(() => publicador.quitar());
  let escrita: ReadonlySet<string> = new Set();
  let aplicando = false;

  const latido = async () => {
    if (!arranque.listo) return;
    const o = aplicando ? null : interpretarOrden(await tauri.leerOrden().catch(() => null));
    if (o) {
      aplicando = true;
      void aplicarOrden(o, puertas).catch((e) => console.warn("[sfmap-puente] orden:", e)).finally(() => { aplicando = false; });
    }
    const pagina = sesion.id;
    if (!pagina) return;
    publicador.publicar(pagina);
    const sel = new Set(lienzo.seleccion.conjunto);
    if (iguales(sel, escrita)) return;
    escrita = sel;
    const elementos = lienzo.elementos.filter((e) => sel.has(String(e.id)));
    void tauri.escribirSeleccion({
      ts: isoSinMilis(new Date()), page_id: pagina, page_name: sesion.nombre,
      ids: elementos.map((e) => String(e.id)), elementos: elementos.map(resumen),
    }).catch(() => undefined);
  };

  let reloj: ReturnType<typeof setInterval> | null = null;
  void arranque.promesa.then(() => tauri.iniciar(modoActual().tipo === "nube")).then(() => {
    reloj = setInterval(() => { void latido(); }, LATIDO_MS);
  }, (e) => console.warn("[sfmap-puente] no arrancó el latido:", e));
  quitar.push(() => { if (reloj) clearInterval(reloj); });

  return () => { for (const q of quitar) q(); };
}
