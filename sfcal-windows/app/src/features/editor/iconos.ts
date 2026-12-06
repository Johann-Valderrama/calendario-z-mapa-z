const NS = "http://www.w3.org/2000/svg";

function forma(tag: string, atributos: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
}

function trazo(w: number, h: number, ancho: number, ...hijos: SVGElement[]): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("width", String(w));
  s.setAttribute("height", String(h));
  s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", String(ancho));
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  s.append(...hijos);
  return s;
}

export function iconoLugar(): SVGSVGElement {
  return trazo(
    10, 10, 1,
    forma("path", { d: "M5 9.2 C3.2 7.1 1.9 5.6 1.9 4 A3.1 3.1 0 0 1 8.1 4 C8.1 5.6 6.8 7.1 5 9.2 Z" }),
    forma("circle", { cx: 5, cy: 4, r: 1.1 }),
  );
}

export function iconoInvitados(): SVGSVGElement {
  return trazo(
    11, 10, 1,
    forma("circle", { cx: 3.6, cy: 3, r: 1.6 }),
    forma("path", { d: "M0.9 8.8 C0.9 6.8 2.1 5.6 3.6 5.6 C5.1 5.6 6.3 6.8 6.3 8.8" }),
    forma("circle", { cx: 7.6, cy: 3.4, r: 1.3 }),
    forma("path", { d: "M7.3 5.9 C8.7 5.9 9.9 6.9 9.9 8.8" }),
  );
}

export function iconoRepetir(): SVGSVGElement {
  return trazo(
    10, 9.5, 1.1,
    forma("path", { d: "M2 4 V3.6 A1.6 1.6 0 0 1 3.6 2 H8" }),
    forma("path", { d: "M6.6 0.6 L8.2 2 L6.6 3.4" }),
    forma("path", { d: "M8 5.5 V5.9 A1.6 1.6 0 0 1 6.4 7.5 H2" }),
    forma("path", { d: "M3.4 6.1 L1.8 7.5 L3.4 8.9" }),
  );
}
