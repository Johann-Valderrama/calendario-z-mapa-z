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
  const id = `sftp-m${++contador}`;
  const mascara = forma("mask", { id });
  mascara.append(
    forma("rect", { width: 16.4, height: 15.5, fill: "#fff" }),
    forma("path", { d: "M5.2 7.85 L7.3 9.95 L11.3 5.55", fill: "none", stroke: "#000", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }),
  );
  return lienzo(16.4, 15.5, mascara, forma("circle", { cx: 8.2, cy: 7.75, r: 6.7, fill: "currentColor", mask: `url(#${id})` }));
}

export function iconoCalendario(): SVGSVGElement {
  const puntos: SVGElement[] = [];
  for (let f = 0; f < 3; f++) for (let c = 0; c < 4; c++) puntos.push(forma("rect", { x: 1.6 + c * 1.5, y: 3.6 + f * 1.25, width: 0.6, height: 0.6, fill: "currentColor" }));
  return lienzo(
    8.5, 8,
    forma("rect", { x: 0.5, y: 0.8, width: 7.5, height: 6.6, rx: 1.4, fill: "none", stroke: "currentColor", "stroke-width": 0.9 }),
    forma("rect", { x: 0.5, y: 0.8, width: 7.5, height: 1.6, rx: 0.9, fill: "currentColor" }),
    ...puntos,
  );
}

export function iconoCerrar(): SVGSVGElement {
  return lienzo(11, 11, forma("path", { d: "M2.2 2.2 L8.8 8.8 M8.8 2.2 L2.2 8.8", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round" }));
}

export function iconoBandera(llena: boolean): SVGSVGElement {
  const d = "M2.4 1 V9.2 M2.4 1.6 H8 L6.6 3.6 L8 5.6 H2.4";
  return lienzo(
    9.5, 10.5,
    forma("path", llena
      ? { d, fill: "currentColor", stroke: "currentColor", "stroke-width": 1, "stroke-linejoin": "round", "stroke-linecap": "round" }
      : { d, fill: "none", stroke: "currentColor", "stroke-width": 1, "stroke-linejoin": "round", "stroke-linecap": "round" }),
  );
}

export function iconoTemporizador(): SVGSVGElement {
  return lienzo(
    9, 10,
    forma("circle", { cx: 4.5, cy: 5.8, r: 3.4, fill: "none", stroke: "currentColor", "stroke-width": 0.9 }),
    forma("path", { d: "M3.4 0.8 H5.6 M4.5 5.8 L5.9 4.4", fill: "none", stroke: "currentColor", "stroke-width": 0.9, "stroke-linecap": "round" }),
  );
}

export function iconoEtiqueta(): SVGSVGElement {
  return lienzo(
    9.5, 9,
    forma("path", { d: "M0.7 0.7 H4.6 L8.6 4.7 L4.7 8.5 L0.7 4.6 Z", fill: "none", stroke: "currentColor", "stroke-width": 0.9, "stroke-linejoin": "round" }),
    forma("circle", { cx: 2.7, cy: 2.7, r: 0.7, fill: "currentColor" }),
  );
}
