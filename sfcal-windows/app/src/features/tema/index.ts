import type { App } from "../app";
import "./tema.css";
import { aplicarTema, type RaizTema } from "./variables";

export type { Paleta } from "./paleta";
export {
  COLOR_ACENTO, COLOR_PRIORIDAD, FUENTE_MONO, FUENTE_SISTEMA, paletaDe, PALETA_CLARA, PALETA_OSCURA, PESO,
  SOBRE_ACENTO, SOBRE_ORO, sombraOverlay, velo,
} from "./paleta";
export { colorDeHex, colorPrioridad, colorTituloEvento } from "./color";
export { aplicarTema, variablesDeTema } from "./variables";
export type { RaizTema } from "./variables";

const MS_ANIMACION = 220;

export function activarTema(app: App, raiz: RaizTema = document.documentElement): () => void {
  aplicarTema(raiz, app.preferencias.actual.dark);
  const quitar = app.preferencias.suscribir((claves) => {
    if (claves.has("dark")) aplicarTema(raiz, app.preferencias.actual.dark);
  });
  exponerDepuracion(app);
  return quitar;
}

export function alternarTema(app: App): Promise<void> {
  const html = typeof document === "undefined" ? null : document.documentElement;
  if (html) {
    html.classList.add("sfcal-tema-animado");
    setTimeout(() => html.classList.remove("sfcal-tema-animado"), MS_ANIMACION);
  }
  return app.preferencias.cambiar({ dark: !app.preferencias.actual.dark });
}

function exponerDepuracion(app: App): void {
  if (typeof window === "undefined") return;
  (window as unknown as { __sfcalTema?: unknown }).__sfcalTema = {
    alternar: () => alternarTema(app),
    oscuro: () => app.preferencias.actual.dark,
  };
}
