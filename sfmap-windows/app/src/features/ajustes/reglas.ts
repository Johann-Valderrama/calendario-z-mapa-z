import type { ModoFondo } from "../tema";


export type ModoTema = "sistema" | "claro" | "oscuro";
export const MODOS_TEMA: readonly { id: ModoTema; nombre: string }[] = [
  { id: "sistema", nombre: "Sistema" }, { id: "claro", nombre: "Claro" }, { id: "oscuro", nombre: "Oscuro" },
];
export const FONDOS: readonly { id: ModoFondo; nombre: string }[] = [
  { id: "liso", nombre: "Liso" }, { id: "puntos", nombre: "Puntos" }, { id: "cuadricula", nombre: "Cuadrícula" },
];

export const TITULO = "Ajustes";
export const SUBTITULO = "Biblioteca local · en este equipo";
export const PIE = "Ctrl + rueda para acercarte · T cambia el tema";
export const MENSAJE_IMPORTAR = "Se añadirá como un lienzo nuevo. Tus otros lienzos se conservan.";

export const temaEfectivo = (modo: ModoTema, sistemaOscuro: boolean): "claro" | "oscuro" =>
  modo === "sistema" ? (sistemaOscuro ? "oscuro" : "claro") : modo;

export const alternado = (actual: "claro" | "oscuro"): ModoTema => (actual === "claro" ? "oscuro" : "claro");
