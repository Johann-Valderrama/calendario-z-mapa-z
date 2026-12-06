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

export function iconoCirculo(): SVGSVGElement {
  return lienzo(16.4, 15.5, forma("circle", { cx: 8.2, cy: 7.75, r: 6.1, fill: "none", stroke: "currentColor", "stroke-width": 1.3 }));
}

export function iconoCirculoHecho(): SVGSVGElement {
  const id = `sfkb-m${++contador}`;
  const mascara = forma("mask", { id });
  mascara.append(
    forma("rect", { width: 16.4, height: 15.5, fill: "#fff" }),
    forma("path", { d: "M5.2 7.85 L7.3 9.95 L11.3 5.55", fill: "none", stroke: "#000", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }),
  );
  return lienzo(16.4, 15.5, mascara, forma("circle", { cx: 8.2, cy: 7.75, r: 6.7, fill: "currentColor", mask: `url(#${id})` }));
}

export function iconoReloj(): SVGSVGElement {
  return lienzo(7.5, 7.5,
    forma("circle", { cx: 3.75, cy: 3.75, r: 3.1, fill: "none", stroke: "currentColor", "stroke-width": 0.7 }),
    forma("path", { d: "M3.75 1.9 V3.75 H5.1", fill: "none", stroke: "currentColor", "stroke-width": 0.7, "stroke-linecap": "round", "stroke-linejoin": "round" }),
  );
}

export function iconoPalomita(): SVGSVGElement {
  return lienzo(7.5, 7.5, forma("path", { d: "M1.2 3.9 L3.1 5.8 L6.4 1.7", fill: "none", stroke: "currentColor", "stroke-width": 1.25, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}
