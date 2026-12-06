import { NOMBRE_APP } from "../marca";

const NS = "http://www.w3.org/2000/svg";

function svg(ancho: number, alto: number, vista: string, ...hijos: SVGElement[]): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("width", String(ancho));
  s.setAttribute("height", String(alto));
  s.setAttribute("viewBox", vista);
  s.setAttribute("aria-hidden", "true");
  s.append(...hijos);
  return s;
}

function forma<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

const trazo = { fill: "none", stroke: "currentColor", "stroke-linecap": "round", "stroke-linejoin": "round" };

export function iconoChevron(izquierda: boolean): SVGSVGElement {
  return svg(9, 9, "0 0 9 9", forma("path", { d: izquierda ? "M5.8 1.2 2.6 4.5 5.8 7.8" : "M3.2 1.2 6.4 4.5 3.2 7.8", ...trazo, "stroke-width": 1.5 }));
}

export function iconoCirculoCheck(): SVGSVGElement {
  return svg(14, 14, "0 0 14 14",
    forma("circle", { cx: 7, cy: 7, r: 5.2, ...trazo, "stroke-width": 1.2 }),
    forma("path", { d: "M4.6 7.2 6.3 8.9 9.4 5.2", ...trazo, "stroke-width": 1.2 }));
}

export function iconoDiana(): SVGSVGElement {
  return svg(11, 11, "0 0 11 11",
    forma("circle", { cx: 5.5, cy: 5.5, r: 3.4, ...trazo, "stroke-width": 1.1 }),
    forma("path", { d: "M5.5 0.8V3 M5.5 8V10.2 M0.8 5.5H3 M8 5.5H10.2", ...trazo, "stroke-width": 1.1 }));
}

export function crearLogoMark(tamano = 22): SVGSVGElement {
  const s = tamano;
  const borde = Math.max(1.2, s * 0.06);
  const d = (s * 0.6 - s * 0.2) / 3;
  const y0 = (s - s * 0.34) / 2;
  const cy = y0 + s * 0.1 + s * 0.1 + s * 0.07;
  const circulo = (i: number, color: string, op: number) =>
    forma("circle", { cx: s * 0.2 + d / 2 + i * (d + s * 0.1), cy, r: d / 2, fill: color, "fill-opacity": op });
  const logo = svg(s, s, `0 0 ${s} ${s}`,
    forma("rect", { x: 0, y: 0, width: s, height: s, rx: s * 0.22, fill: "#141418", stroke: "#8C27F1", "stroke-width": borde }),
    forma("rect", { x: s * 0.22, y: y0, width: s * 0.56, height: s * 0.1, rx: s * 0.05, fill: "#8C27F1" }),
    circulo(0, "#a1a1aa", 0.9), circulo(1, "#a1a1aa", 0.9), circulo(2, "#ff9101", 1));
  logo.setAttribute("overflow", "visible");
  logo.removeAttribute("aria-hidden");
  logo.setAttribute("role", "img");
  logo.setAttribute("aria-label", NOMBRE_APP);
  logo.dataset.testid = "logo-mark";
  return logo;
}
