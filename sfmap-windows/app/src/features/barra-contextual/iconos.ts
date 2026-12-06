
const f = (n: number) => String(Math.round(n * 1000) / 1000);
type P = readonly [number, number];

const linea = (a: P, b: P) => `<path d="M${f(a[0])},${f(a[1])}L${f(b[0])},${f(b[1])}"/>`;
const poli = (pts: readonly P[], cerrar = true) =>
  `<path d="M${pts.map((p) => `${f(p[0])},${f(p[1])}`).join("L")}${cerrar ? "Z" : ""}"/>`;
const llena = (pts: readonly P[]) =>
  `<path fill="currentColor" stroke="none" d="M${pts.map((p) => `${f(p[0])},${f(p[1])}`).join("L")}Z"/>`;
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(r, w / 2))}" ry="${f(Math.min(r, h / 2))}"/>`;
const rrLleno = (x: number, y: number, w: number, h: number, r: number) =>
  `<rect fill="currentColor" stroke="none" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(r, w / 2))}" ry="${f(Math.min(r, h / 2))}"/>`;
const elipse = (x: number, y: number, w: number, h: number) =>
  `<ellipse cx="${f(x + w / 2)}" cy="${f(y + h / 2)}" rx="${f(w / 2)}" ry="${f(h / 2)}"/>`;
const elipseLlena = (x: number, y: number, w: number, h: number) =>
  `<ellipse fill="currentColor" stroke="none" cx="${f(x + w / 2)}" cy="${f(y + h / 2)}" rx="${f(w / 2)}" ry="${f(h / 2)}"/>`;
const rectLleno = (x: number, y: number, w: number, h: number) =>
  `<rect fill="currentColor" stroke="none" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/>`;
const arco = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  return `<path d="M${f(x0)},${f(y0)}A${f(r)},${f(r)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)},${f(y1)}"/>`;
};
const camino = (d: string, extra = "") => `<path ${extra} d="${d}"/>`;
const grupo = (attrs: string, ...hijos: string[]) => `<g ${attrs}>${hijos.join("")}</g>`;
const PI = Math.PI;

function cabeza(a: P, b: P, largo = 6.2, ancho = 3.4): string {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const p1: P = [b[0] - Math.cos(ang) * largo - Math.sin(ang) * ancho, b[1] - Math.sin(ang) * largo + Math.cos(ang) * ancho];
  const p2: P = [b[0] - Math.cos(ang) * largo + Math.sin(ang) * ancho, b[1] - Math.sin(ang) * largo - Math.cos(ang) * ancho];
  return llena([b, p1, p2]);
}

function estrella(): string {
  const pts: P[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (PI * i) / 5 - PI / 2, r = i % 2 === 0 ? 8.6 : 3.8;
    pts.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
  }
  return llena(pts);
}

function engrane(): string {
  const n = 8, paso = (2 * PI) / 8, fuera = 10.2, dentro = 7.2;
  const p = (a: number, r: number): P => [12 + Math.cos(a) * r, 12 + Math.sin(a) * r];
  const cam: P[] = [];
  for (let i = 0; i < n; i++) {
    const s = i * paso - paso / 2;
    cam.push(p(s + paso * 0.08, fuera), p(s + paso * 0.42, fuera), p(s + paso * 0.58, dentro), p(s + paso * 0.92, dentro));
  }
  return poli(cam) + elipse(12 - 3.4, 12 - 3.4, 6.8, 6.8);
}

export const ICONOS: Record<string, string> = {
  carpeta: camino("M3.2,18.8L3.2,7.4Q3.2,6 4.6,6L9,6L11.2,8.6L19.4,8.6Q20.8,8.6 20.8,10L20.8,18.8Z"),
  carpetaAbierta: camino("M3.2,18.6L3.2,7.4Q3.2,6 4.6,6L9,6L11.2,8.6L17.6,8.6Q19,8.6 19,10L19,11.6") + poli([[3.2, 18.6], [6.6, 11.6], [21.9, 11.6], [18.5, 18.6]]),
  chevronDerecha: poli([[9.5, 6], [15.5, 12], [9.5, 18]], false),
  chevronAbajo: poli([[6, 9.5], [12, 15.5], [18, 9.5]], false),
  chevronArriba: poli([[6, 14.5], [12, 8.5], [18, 14.5]], false),
  lupa: elipse(4.5, 4.5, 12, 12) + linea([15.5, 15.5], [20, 20]),
  mas: linea([12, 5], [12, 19]) + linea([5, 12], [19, 12]),
  menos: linea([5, 12], [19, 12]),
  equis: grupo('stroke-width="1.9"', linea([7.4, 7.4], [16.6, 16.6]), linea([16.6, 7.4], [7.4, 16.6])),
  encuadrar:
    poli([[4, 9], [4, 4.5], [8.5, 4.5]], false) + poli([[4, 15], [4, 19.5], [8.5, 19.5]], false) +
    poli([[20, 9], [20, 4.5], [15.5, 4.5]], false) + poli([[20, 15], [20, 19.5], [15.5, 19.5]], false),
  recargar: arco(12, 12, 7.5, PI * 0.35, PI * 1.75) + poli([[17.2, 3.4], [17.6, 8.4], [12.6, 8]], false),
  puntos: [7, 12, 17].map((y) => elipseLlena(10.8, y - 1.2, 2.4, 2.4)).join(""),
  luna: camino("M19,14.4C13.6,15.6 8.4,10.4 9.6,5C5.6,7 4,20 12,20C15.5,20 18.2,17.8 19,14.4Z"),
  sol: elipse(8.6, 8.6, 6.8, 6.8) + Array.from({ length: 8 }, (_, i) => {
    const a = (i * PI) / 4, l = i % 2 === 0 ? 3.4 : 2.4;
    return linea([12 + Math.cos(a) * 8.6, 12 + Math.sin(a) * 8.6], [12 + Math.cos(a) * (8.6 + l), 12 + Math.sin(a) * (8.6 + l)]);
  }).join(""),
  lienzo:
    rr(3.4, 4.8, 17.2, 14.4, 2.6) +
    grupo('stroke-width="1.35"', rr(6.3, 7.6, 5.2, 3.8, 1.1), rr(12.6, 12.6, 5.2, 3.8, 1.1)) +
    poli([[8.9, 11.4], [8.9, 14.5], [12.6, 14.5]], false),
  lienzoMas:
    rr(2.6, 4.2, 14.2, 12.2, 2.4) + grupo('stroke-width="1.3"', rr(5, 6.6, 4.6, 3.4, 1)) + poli([[7.3, 10], [7.3, 12.8], [12.6, 12.8]], false) +
    grupo('stroke-width="2"', linea([18.6, 15.2], [18.6, 21.4]), linea([15.5, 18.3], [21.7, 18.3])),
  carpetaMas:
    camino("M2.6,16.4L2.6,6.4Q2.6,5.1 3.9,5.1L7.8,5.1L9.8,7.4L15.9,7.4Q17.2,7.4 17.2,8.7L17.2,16.4Z") +
    grupo('stroke-width="2"', linea([18.6, 15.2], [18.6, 21.4]), linea([15.5, 18.3], [21.7, 18.3])),

  cursor: llena([[4, 4], [11.07, 21], [13.58, 13.61], [21, 11.07]]),
  mano:
    rrLleno(6.6, 11, 11.4, 9.4, 4.2) + rrLleno(8.4, 6.2, 2.4, 7, 1.2) + rrLleno(11.2, 4.6, 2.4, 8.6, 1.2) +
    rrLleno(14, 6.2, 2.4, 7, 1.2) + rrLleno(4.2, 12.4, 2.4, 5.4, 1.2),
  nota: `<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7,4H17A3,3 0 0 1 20,7V17A3,3 0 0 1 17,20H7A3,3 0 0 1 4,17V7A3,3 0 0 1 7,4ZM13.5,13.5H20V20H13.5Z"/>`,
  textoT: llena([[4, 4.5], [20, 4.5], [20, 8.5], [18, 8.5], [18, 7.5], [13, 7.5], [13, 18.5], [15, 18.5], [15, 20.5], [9, 20.5], [9, 18.5], [11, 18.5], [11, 7.5], [6, 7.5], [6, 8.5], [4, 8.5]]),
  cuadrado: rrLleno(4.5, 5.5, 15, 13, 3),
  circulo: elipseLlena(4.2, 4.2, 15.6, 15.6),
  triangulo: llena([[12, 4.6], [20, 19], [4, 19]]),
  rombo: llena([[12, 4], [20, 12], [12, 20], [4, 12]]),
  estrella: estrella(),
  pildora: rrLleno(3.5, 7.5, 17, 9, 4.5),
  hexagono: llena([[8, 5], [16, 5], [20, 12], [16, 19], [8, 19], [4, 12]]),
  flechaFigura: llena([[3.5, 9.5], [13, 9.5], [13, 5.5], [20.5, 12], [13, 18.5], [13, 14.5], [3.5, 14.5]]),
  conector: poli([[4.2, 19.8], [13.6, 10.4]], false) + poli([[9.6, 4.2], [19.8, 4.2], [19.8, 14.4]], false) + linea([19.8, 4.2], [13.4, 10.6]),
  seccion:
    llena([[4, 5], [9, 5], [9, 8], [7, 8], [7, 10], [4, 10]]) + llena([[15, 5], [20, 5], [20, 10], [17, 10], [17, 8], [15, 8]]) +
    llena([[20, 14], [20, 19], [15, 19], [15, 16], [17, 16], [17, 14]]) + llena([[9, 19], [4, 19], [4, 14], [7, 14], [7, 16], [9, 16]]),
  lapiz: `<path fill="currentColor" stroke="none" d="M16.6,3.4C18.2,1.9 20.9,2.6 20.6,7.4L7.5,20.5L2,22L3.5,16.5Z"/>`,
  marcador: llena([[15.5, 3.6], [20.4, 8.5], [9.4, 19.5], [4.5, 19.5], [4.5, 14.6]]) + grupo('stroke-width="2.4"', linea([4.5, 22], [19.5, 22])),
  goma: llena([[7.4, 16.6], [14.4, 6.4], [19.6, 10], [12.6, 20.2]]) + grupo('stroke-width="2.2"', linea([3.6, 21.6], [20.4, 21.6])),
  tabla: `<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6,4.8H18A2.4,2.4 0 0 1 20.4,7.2V16.8A2.4,2.4 0 0 1 18,19.2H6A2.4,2.4 0 0 1 3.6,16.8V7.2A2.4,2.4 0 0 1 6,4.8ZM3.6,9.6H20.4V11.6H3.6ZM11.1,11.6H13.1V19.2H11.1Z"/>`,
  imagen:
    grupo('stroke-width="2.1"', rr(3.6, 5.4, 16.8, 13.2, 2.4), elipse(7, 8.4, 3, 3), poli([[4.6, 17.4], [10, 12.4], [13.4, 15.4], [16, 13], [19.4, 16.4]], false)),
  embed: grupo('stroke-width="2.1"', rr(3.6, 5, 16.8, 14, 2.4), linea([3.6, 9.2], [20.4, 9.2])) + elipseLlena(5.8, 6.4, 1.6, 1.6) + elipseLlena(8.6, 6.4, 1.6, 1.6),
  codigo: grupo('stroke-width="2.1"', poli([[8.6, 7.6], [4, 12], [8.6, 16.4]], false), poli([[15.4, 7.6], [20, 12], [15.4, 16.4]], false), linea([13.4, 5.4], [10.6, 18.6])),

  negrita:
    grupo('stroke-width="2.4"', linea([7.6, 4.6], [7.6, 19.4]),
      camino("M7.6,4.6L13.4,4.6C17.6,4.6 17.6,11.6 13.4,11.6L7.6,11.6"),
      camino("M7.6,11.6L14.2,11.6C18.8,11.6 18.8,19.4 14.2,19.4L7.6,19.4")),
  cursiva: linea([9.5, 5], [18, 5]) + linea([6, 19], [14.5, 19]) + linea([14, 5], [10.5, 19]),
  subrayado: poli([[7, 4.5], [7, 12], [17, 12], [17, 4.5]], false) + arco(12, 12, 5, 0, PI) + linea([6, 19.5], [18, 19.5]),
  colorTexto: poli([[5.4, 15.6], [12, 4.6], [18.6, 15.6]], false) + linea([8.3, 11.6], [15.7, 11.6]) + rectLleno(4.6, 18.4, 14.8, 3.4),
  resaltar: poli([[6.5, 13.5], [14, 6], [18, 10], [10.5, 17.5], [6.5, 17.5]], false) + rectLleno(4.5, 19.5, 15, 2.6),
  contornoIcono: grupo('stroke-width="2.6"', rr(4.5, 6, 15, 12, 2.6)),
  rellenoIcono: rrLleno(4.5, 6, 15, 12, 2.6),
  enlace: [[-2.6, 2.6], [2.6, -2.6]].map(([dx, dy]) =>
    `<g transform="translate(${12 + dx} ${12 + dy}) rotate(-45)"><rect x="-5.6" y="-2.9" width="11.2" height="5.8" rx="2.9" ry="2.9"/></g>`).join(""),
  candado: rr(5.4, 10.6, 13.2, 9.4, 2.2) + arco(12, 10.4, 3.8, PI, 2 * PI),
  candadoAbierto: rr(5.4, 10.6, 13.2, 9.4, 2.2) + arco(16.6, 10.4, 3.8, PI, PI * 1.75),
  destello: poli([[12, 3.6], [14, 9.6], [20, 11.6], [14, 13.6], [12, 19.6], [10, 13.6], [4, 11.6], [10, 9.6]]) + elipseLlena(18, 4.4, 2.4, 2.4),
  chincheta: poli([[9, 3.6], [15, 3.6], [14, 9.6], [17.6, 13.2], [6.4, 13.2], [10, 9.6]]) + linea([12, 13.2], [12, 20.4]),
  esquina: poli([[5, 19], [5, 10], [10, 5], [19, 5]], false),
  recortar: linea([7, 3], [7, 17]) + linea([3, 7], [17, 7]) + linea([7, 17], [21, 17]) + linea([17, 7], [17, 21]),
  basura:
    linea([4.4, 6.6], [19.6, 6.6]) + poli([[6.6, 6.6], [7.6, 20], [16.4, 20], [17.4, 6.6]], false) +
    poli([[9.4, 6.6], [9.4, 4], [14.6, 4], [14.6, 6.6]], false) + linea([10.4, 10], [10.8, 16.6]) + linea([13.6, 10], [13.2, 16.6]),
  duplicar: rr(8, 8, 12, 12, 2.2) + poli([[15.6, 4.6], [4.6, 4.6], [4.6, 15.6]], false),
  agrupar: rr(7, 7, 7, 7, 1.6) + rr(12, 12, 7, 7, 1.6) + `<rect fill="none" stroke-dasharray="2.2 2" x="3.6" y="3.6" width="18.8" height="18.8"/>`,
  desagrupar: rr(4.4, 4.4, 8, 8, 1.8) + rr(13.6, 13.6, 8, 8, 1.8),
  alFrente: rr(4.4, 4.4, 11, 11, 2) + `<rect fill="currentColor" x="8.6" y="8.6" width="11" height="11" rx="2" ry="2"/>`,
  alFondo:
    `<rect fill="currentColor" x="4.4" y="4.4" width="11" height="11" rx="2" ry="2"/>` +
    `<rect fill="none" stroke-width="3.2" x="8.6" y="8.6" width="11" height="11" rx="2" ry="2"/>`,
  tresPuntos: [6.4, 12, 17.6].map((x) => elipseLlena(x - 1.3, 10.7, 2.6, 2.6)).join(""),
  deshacer: camino("M4,8.5H13.5A5.5,5.5 0 0 1 19,14A5.5,5.5 0 0 1 13.5,19.5H8") + poli([[7.5, 5], [4, 8.5], [7.5, 12]], false),
  rehacer: grupo('transform="translate(24 0) scale(-1 1)"', camino("M4,8.5H13.5A5.5,5.5 0 0 1 19,14A5.5,5.5 0 0 1 13.5,19.5H8"), poli([[7.5, 5], [4, 8.5], [7.5, 12]], false)),
  descargar: linea([12, 3.6], [12, 15]) + poli([[7.4, 10.6], [12, 15.2], [16.6, 10.6]], false) + poli([[4.4, 15.6], [4.4, 20], [19.6, 20], [19.6, 15.6]], false),
  fondoLiso: rr(4, 4, 16, 16, 2.4),
  fondoPuntos: [7, 12, 17].flatMap((y) => [7, 12, 17].map((x) => elipseLlena(x - 1.1, y - 1.1, 2.2, 2.2))).join(""),
  fondoCuadricula: rr(4, 4, 16, 16, 2.4) + linea([4, 12], [20, 12]) + linea([12, 4], [12, 20]),
  figuras: rr(3.6, 3.6, 9.6, 9.6, 1.8) + elipse(11.4, 11.4, 9.2, 9.2),
  panel: rr(3.4, 5.4, 17.2, 13.2, 2.4) + linea([10.2, 5.4], [10.2, 18.6]) + rectLleno(4.9, 8.2, 4, 1.5) + rectLleno(4.9, 11.4, 4, 1.5),
  engrane: engrane(),
  interrogacion: arco(12, 8.6, 3.8, PI * 0.9, PI * 2.3) + linea([12, 12.4], [12, 15.4]) + elipseLlena(10.8, 18, 2.4, 2.4),
  compilar: poli([[4.2, 7.4], [13.2, 7.4]], false) + poli([[4.2, 12], [11, 12]], false) + poli([[4.2, 16.6], [13.2, 16.6]], false) + poli([[15.6, 7.6], [20, 12], [15.6, 16.4]], false),
};

export function alinear(modo: string): string {
  const ys = [6.5, 10.2, 13.8, 17.5];
  return ys.map((y, i) => {
    const w = i % 2 === 1 ? 10 : 16;
    const x = modo === "left" ? 4 : modo === "right" ? 20 - w : 12 - w / 2;
    return linea([x, y], [x + w, y]);
  }).join("");
}

export function lineaEstilo(estilo: string): string {
  const dash = estilo === "dashed" ? ' stroke-dasharray="4.4 3"' : estilo === "dotted" ? ' stroke-dasharray="0.1 4"' : "";
  return grupo(`stroke-width="2.2"${dash}`, linea([3.4, 12], [20.6, 12]));
}

export function ruta(tipo: string): string {
  if (tipo === "recta") return poli([[4, 19], [20, 5]], false);
  if (tipo === "curva") return camino("M4,19C12,19 12,5 20,5");
  return poli([[4, 19], [12, 19], [12, 5], [20, 5]], false);
}

export function punta(tipo: string, invertida = false): string {
  let c = linea([3, 12], [14, 12]);
  switch (tipo) {
    case "ninguna": break;
    case "circulo": c += elipseLlena(14.4, 9.4, 5.2, 5.2); break;
    case "barra": c += grupo('stroke-width="2.4"', linea([17, 6.4], [17, 17.6])); break;
    case "rombo": c += llena([[20.6, 12], [17, 8.4], [13.4, 12], [17, 15.6]]); break;
    case "triangulo": c += llena([[20.6, 12], [13.4, 7.6], [13.4, 16.4]]); break;
    default: c += poli([[14, 7.6], [20.6, 12], [14, 16.4]], false);
  }
  return invertida ? grupo('transform="translate(24 0) scale(-1 1)"', c) : c;
}

export function clase(k: string): string {
  switch (k) {
    case "agente": return grupo('stroke-width="2.2" stroke-dasharray="0.1 3.6"', linea([3.4, 12], [20.6, 12]));
    case "fragil": return grupo('stroke-width="2.2" stroke-dasharray="4.4 3"', linea([3.4, 12], [20.6, 12]));
    case "hueco": return grupo('stroke-width="1.2" stroke-dasharray="3 3"', linea([3.4, 12], [20.6, 12]));
    default: return grupo('stroke-width="1.8"', linea([3.4, 12], [20.6, 12]));
  }
}

export function grosor(g: number): string {
  const h = Math.max(2, Math.min(9, g * 0.8));
  return rrLleno(3.4, 12 - h / 2, 17.2, h, h / 2);
}

export function flecha(forma: string): string {
  const base = (c: string) => grupo('stroke-width="2.6"', c);
  if (forma === "recta") return base(linea([4.4, 19.6], [16.4, 7.6])) + cabeza([14.4, 9.6], [20.2, 3.8], 7.4, 4.2);
  if (forma === "curva") return base(camino("M4.2,19.8C5.4,11.2 11.6,7.4 17.4,6.6")) + cabeza([14.6, 8.6], [20.4, 4.2], 7.4, 4.2);
  return base(poli([[4.2, 19.8], [4.2, 9.2], [16.4, 9.2]], false)) + cabeza([14.4, 9.2], [20.4, 9.2]);
}

export const ICONO_FIGURA: Record<string, string> = {
  rect: "cuadrado", ellipse: "circulo", triangle: "triangulo", diamond: "rombo", star: "estrella", pill: "pildora",
  hexagon: "hexagono", arrow: "flechaFigura",
};

export function interiorDe(nombre: string): string {
  const [base, a, b] = nombre.split(":");
  switch (base) {
    case "alinear": return alinear(a);
    case "linea": return lineaEstilo(a);
    case "ruta": return ruta(a);
    case "punta": return punta(a, b === "inv");
    case "clase": return clase(a);
    case "grosor": return grosor(Number(a));
    case "flecha": return flecha(a);
    case "figura": return ICONOS[ICONO_FIGURA[a] ?? "figuras"] ?? ICONOS.figuras;
    default: return ICONOS[base] ?? "";
  }
}

export function svgIcono(nombre: string, lado = 18): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${lado}" height="${lado}" fill="none" ` +
    `stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `${interiorDe(nombre)}</svg>`;
}

export const NOMBRES_SPEC_46 = [
  "carpeta", "carpetaAbierta", "lienzo", "lienzoMas", "carpetaMas", "equis", "chevronAbajo", "chevronArriba", "chevronDerecha", "lupa",
  "mas", "menos", "encuadrar", "recargar", "puntos", "luna", "sol", "cursor", "mano", "nota", "textoT", "cuadrado", "circulo",
  "triangulo", "rombo", "estrella", "pildora", "hexagono", "flechaFigura", "conector", "seccion", "lapiz", "marcador", "goma", "tabla",
  "imagen", "embed", "codigo", "negrita", "cursiva", "subrayado", "colorTexto", "resaltar", "contornoIcono", "rellenoIcono", "enlace",
  "candado", "candadoAbierto", "destello", "chincheta", "esquina", "recortar", "basura", "duplicar", "agrupar", "desagrupar",
  "alFrente", "alFondo", "tresPuntos", "deshacer", "rehacer", "descargar", "fondoLiso", "fondoPuntos", "fondoCuadricula", "figuras",
  "panel", "engrane", "interrogacion", "compilar",
] as const;
export const PARAMETRICOS_SPEC_46 = [
  ...["left", "center", "right"].map((m) => `alinear:${m}`),
  ...["solid", "dashed", "dotted"].map((m) => `linea:${m}`),
  ...["ortogonal", "recta", "curva"].map((m) => `ruta:${m}`),
  ...["ninguna", "flecha", "triangulo", "rombo", "circulo", "barra"].map((m) => `punta:${m}`),
  ...["flujo", "agente", "fragil", "hueco"].map((m) => `clase:${m}`),
  "grosor:3", "grosor:6", "grosor:12",
  ...["codos", "recta", "curva"].map((m) => `flecha:${m}`),
] as const;
