import { interiorDe } from "../barra-contextual";
import { CURSOR_PUNTO_FINO } from "../goma";
import { defDe } from "./catalogo";


const url = (svg: string, x: number, y: number, respaldo: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${respaldo}`;
const envolver = (lado: number, interior: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">${interior}</svg>`;

const NEGRO = "rgba(0,0,0,0.92)";

export const CURSOR_LAPIZ = url(envolver(24,
  `<path d="M16.6,3.4C18.2,1.9 20.9,2.6 20.6,7.4L7.5,20.5L2,22L3.5,16.5Z" fill="#fff" stroke="${NEGRO}" stroke-width="1.4" stroke-linejoin="round"/>` +
  `<path d="M5.3,14.7L9.3,18.7" stroke="${NEGRO}" stroke-width="1.1" fill="none"/>`), 2, 22, "crosshair");

export const CURSOR_MARCADOR = url(envolver(24,
  `<path d="M15.5,3L21,8.5L9,20.5L3.5,20.5L3.5,15Z" fill="#fff" stroke="${NEGRO}" stroke-width="1.4" stroke-linejoin="round"/>` +
  `<path d="M5.9,12.6L11.4,18.1" stroke="${NEGRO}" stroke-width="1.1" fill="none"/>`), 3.5, 20.5, "crosshair");

export function cursorColocacion(icono: string): string {
  const glifo = interiorDe(icono);
  const estampa = (color: string, extra = "") =>
    `<g transform="translate(14.5 14.5) scale(${13 / 24})" color="${color}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${extra}>${glifo}</g>`;
  const cruz = (color: string, ancho: number) =>
    `<path d="M8,1.8L8,14.2M1.8,8L14.2,8" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" fill="none"/>`;
  return url(envolver(28,
    cruz("#fff", 3.4) + cruz(NEGRO, 1.6) + estampa("#000", 'stroke-width="3.4" opacity="0.92"') + estampa("#fff")), 8, 8, "crosshair");
}

export function cursorDe(id: string): string {
  switch (id) {
    case "seleccionar": return "default";
    case "pan": return "grab";
    case "text": return "text";
    case "pen": return CURSOR_LAPIZ;
    case "highlighter": return CURSOR_MARCADOR;
    case "eraser": return CURSOR_PUNTO_FINO;
    default: return cursorColocacion(defDe(id)?.icono ?? "cursor");
  }
}
