const NS = "http://www.w3.org/2000/svg";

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

function forma(tag: string, atributos: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
}

export function iconoLateral(): SVGSVGElement {
  return trazo(
    14.5, 11.5, 1.4,
    forma("rect", { x: 0.75, y: 0.75, width: 13, height: 10, rx: 2.4 }),
    forma("line", { x1: 5.2, y1: 0.9, x2: 5.2, y2: 10.6 }),
    forma("line", { x1: 2.3, y1: 3.4, x2: 3.5, y2: 3.4, "stroke-width": 0.9 }),
    forma("line", { x1: 2.3, y1: 5.7, x2: 3.5, y2: 5.7, "stroke-width": 0.9 }),
    forma("line", { x1: 2.3, y1: 8, x2: 3.5, y2: 8, "stroke-width": 0.9 }),
  );
}

export function iconoChevron(izquierda: boolean): SVGSVGElement {
  return trazo(6.5, 11, 2, forma("path", { d: izquierda ? "M5.5 1 L1 5.5 L5.5 10" : "M1 1 L5.5 5.5 L1 10" }));
}

export function iconoSol(): SVGSVGElement {
  const c = 7.25;
  const rayos = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const r0 = 4.6, r1 = 6.4;
    return forma("line", {
      x1: (c + Math.cos(a) * r0).toFixed(2), y1: (c + Math.sin(a) * r0).toFixed(2),
      x2: (c + Math.cos(a) * r1).toFixed(2), y2: (c + Math.sin(a) * r1).toFixed(2),
    });
  });
  return trazo(14.5, 14.5, 1.45, forma("circle", { cx: c, cy: c, r: 2.9 }), ...rayos);
}

export function iconoLuna(): SVGSVGElement {
  return trazo(13, 13, 1.5, forma("path", { d: "M8.4 1.2 A5.5 5.5 0 1 0 11.8 9.4 A4.4 4.4 0 0 1 8.4 1.2 Z" }));
}
