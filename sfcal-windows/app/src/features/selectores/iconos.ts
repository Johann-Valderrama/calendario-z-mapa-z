const NS = "http://www.w3.org/2000/svg";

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

export function iconoBandera(llena: boolean): SVGSVGElement {
  const d = "M2.4 1 V9.2 M2.4 1.6 H8 L6.6 3.6 L8 5.6 H2.4";
  const atributos = { d, "stroke-width": 1, "stroke-linejoin": "round", "stroke-linecap": "round", stroke: "currentColor" };
  return lienzo(9.5, 10.5, forma("path", { ...atributos, fill: llena ? "currentColor" : "none" }));
}

export function iconoTemporizador(): SVGSVGElement {
  return lienzo(
    9, 10,
    forma("circle", { cx: 4.5, cy: 5.8, r: 3.4, fill: "none", stroke: "currentColor", "stroke-width": 0.9 }),
    forma("path", { d: "M3.4 0.8 H5.6 M4.5 5.8 L5.9 4.4", fill: "none", stroke: "currentColor", "stroke-width": 0.9, "stroke-linecap": "round" }),
  );
}

export function iconoPunto(): SVGSVGElement {
  return lienzo(7, 7, forma("circle", { cx: 3.5, cy: 3.5, r: 3.5, fill: "currentColor" }));
}

export function iconoSelector(): SVGSVGElement {
  return lienzo(
    6.5, 10,
    forma("path", {
      d: "M0.9 3.6 L3.25 1.2 L5.6 3.6 M0.9 6.4 L3.25 8.8 L5.6 6.4",
      fill: "none", stroke: "currentColor", "stroke-width": 1.3, "stroke-linecap": "round", "stroke-linejoin": "round",
    }),
  );
}
