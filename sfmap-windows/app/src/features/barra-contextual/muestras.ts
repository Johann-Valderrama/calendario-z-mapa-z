import { rolDe, type Tema } from "../tema";
import type { Icono } from "./plan";
import { svgIcono } from "./iconos";
import { svgNodo } from "./dom";


const svg = (lado: number, interior: string, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" width="${lado}" height="${lado}" class="sf-muestra" aria-hidden="true" focusable="false" ${extra}>${interior}</svg>`;

export function muestraColor(color: string, marcada: boolean, t: Tema): string {
  const trazo = marcada ? t.acento : t.roles.card.trazo.color;
  return svg(20, `<rect x="1" y="1" width="18" height="18" rx="6" ry="6" fill="${color}" stroke="${trazo}" stroke-width="${marcada ? 2 : 1}"/>`);
}

export function muestraDeRol(rol: string | null, t: Tema): string {
  if (rol === null) {
    return svg(16, `<rect x="1.5" y="1.5" width="13" height="13" rx="4" ry="4" fill="none" stroke="${t.pieTexto}" stroke-width="2" stroke-dasharray="2.4 2"/>`);
  }
  const e = rolDe(t, rol);
  const dash = e.trazo.estilo === "dashed" ? ` stroke-dasharray="3 2"` : e.trazo.estilo === "dotted" ? ` stroke-dasharray="0.1 2.6" stroke-linecap="round"` : "";
  return svg(16, `<rect x="1.5" y="1.5" width="13" height="13" rx="4" ry="4" fill="${e.relleno}" stroke="${e.trazo.color}" stroke-width="2"${dash}/>`);
}

export function muestraDeTinte(nombre: string, t: Tema): string {
  const tin = t.tintes[nombre] ?? t.tintes.neutro;
  return svg(16, `<rect x="1" y="1" width="14" height="14" rx="5" ry="5" fill="${tin.relleno}" stroke="${tin.filo}" stroke-width="2"/>`);
}

export function iconoDom(i: Icono, t: Tema, lado = 18): Element {
  if (typeof i === "string") return svgNodo(svgIcono(i, lado));
  if ("base" in i) {
    const n = svgNodo(svgIcono(i.base, lado));
    (n as SVGElement).style.color = i.color;
    return n;
  }
  if ("rol" in i) return svgNodo(muestraDeRol(i.rol, t));
  if ("tinte" in i) return svgNodo(muestraDeTinte(i.tinte, t));
  return svgNodo(muestraColor(i.color, i.marcada, t));
}
