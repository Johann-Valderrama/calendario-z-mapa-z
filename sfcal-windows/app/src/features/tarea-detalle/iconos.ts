const NS = "http://www.w3.org/2000/svg";
let contador = 0;

function forma(tag: string, atributos: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
}

function lienzo(w: number, h: number, ...hijos: SVGElement[]): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("width", String(w));
  s.setAttribute("height", String(h));
  s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  s.setAttribute("aria-hidden", "true");
  s.append(...hijos);
  return s;
}

export function iconoCirculo(tam: number): SVGSVGElement {
  const w = tam * 1.1538, h = tam * 1.1923;
  return lienzo(w, h, forma("circle", { cx: w / 2, cy: h / 2, r: tam * 0.45, fill: "none", stroke: "currentColor", "stroke-width": tam * 0.1 }));
}

export function iconoCirculoHecho(tam: number): SVGSVGElement {
  const w = tam * 1.1538, h = tam * 1.1923;
  const id = `std-m${++contador}`;
  const mascara = forma("mask", { id });
  const k = tam / 13;
  mascara.append(
    forma("rect", { width: w, height: h, fill: "#fff" }),
    forma("path", {
      d: `M${w / 2 - 3 * k} ${h / 2} L${w / 2 - 0.9 * k} ${h / 2 + 2.1 * k} L${w / 2 + 3.1 * k} ${h / 2 - 2.3 * k}`,
      fill: "none", stroke: "#000", "stroke-width": 1.5 * k, "stroke-linecap": "round", "stroke-linejoin": "round",
    }),
  );
  return lienzo(w, h, mascara, forma("circle", { cx: w / 2, cy: h / 2, r: tam * 0.51, fill: "currentColor", mask: `url(#${id})` }));
}

export function iconoEtiqueta(): SVGSVGElement {
  return lienzo(
    9.5, 9,
    forma("path", { d: "M0.7 0.7 H4.6 L8.6 4.7 L4.7 8.5 L0.7 4.6 Z", fill: "none", stroke: "currentColor", "stroke-width": 0.9, "stroke-linejoin": "round" }),
    forma("circle", { cx: 3, cy: 3, r: 0.7, fill: "currentColor" }),
  );
}
