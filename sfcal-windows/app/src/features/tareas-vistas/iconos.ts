const NS = "http://www.w3.org/2000/svg";
let contador = 0;

function forma(tag: string, atributos: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
}

function lienzo(...hijos: SVGElement[]): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 16.4 16.4");
  s.setAttribute("aria-hidden", "true");
  s.append(...hijos);
  return s;
}

export function iconoCirculo(): SVGSVGElement {
  return lienzo(forma("circle", { cx: 8.2, cy: 8.2, r: 6.1, fill: "none", stroke: "currentColor", "stroke-width": 1.3 }));
}

export function iconoCirculoHecho(): SVGSVGElement {
  const id = `sftv-m${++contador}`;
  const mascara = forma("mask", { id });
  mascara.append(
    forma("rect", { width: 16.4, height: 16.4, fill: "#fff" }),
    forma("path", { d: "M5.2 8.3 L7.3 10.4 L11.3 6", fill: "none", stroke: "#000", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }),
  );
  return lienzo(mascara, forma("circle", { cx: 8.2, cy: 8.2, r: 6.7, fill: "currentColor", mask: `url(#${id})` }));
}

export function bordePunteado(): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("class", "sftv-borde");
  s.setAttribute("aria-hidden", "true");
  s.append(forma("rect", {}));
  return s;
}
