
export interface Muestra { id: string; color: string | null; etiqueta: string }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const NOMBRES_18 = [
  "rojo", "naranja", "ambar", "lima", "verde", "turquesa", "cian", "azul", "indigo",
  "violeta", "rosa", "carmin", "cafe", "pizarra", "grafito", "negro", "gris", "blanco",
];
const muestras = (ids: string[], colores: string[]): Muestra[] => ids.map((id, i) => ({ id, color: colores[i], etiqueta: cap(id) }));

export const SIN_COLOR: Muestra = { id: "tema", color: null, etiqueta: "Del tema (sigue al claro/oscuro)" };
export const MARCA: Muestra[] = [
  { id: "morado", color: "#8C27F1", etiqueta: "Morado de marca" },
  { id: "oro", color: "#ff9101", etiqueta: "Oro de marca" },
];
export const TRAZOS = muestras(NOMBRES_18, [
  "#e5484d", "#f76b15", "#e0a90a", "#8ab917", "#26a769", "#0eaa9b", "#0d9bd4", "#3a6ff0", "#6355e0",
  "#9333ea", "#e2429b", "#c02456", "#95653b", "#64748b", "#3f3f4a", "#101014", "#a8a8b3", "#ffffff",
]);
export const RELLENOS = muestras(NOMBRES_18, [
  "#fde8e8", "#feeade", "#fdf3d6", "#eef7d8", "#e0f5ea", "#dcf4f2", "#ddf0fa", "#e4ecfd", "#e7e5fb",
  "#f3e6fe", "#fce3f0", "#fbe0e8", "#f2e8df", "#e9edf2", "#e4e4e8", "#d6d6dc", "#f0f0f3", "#ffffff",
]);
export const RESALTADOS = muestras(["amarillo", "verde", "cian", "rosa", "morado", "oro"], [
  "rgba(255,224,80,.62)", "rgba(120,231,160,.55)", "rgba(120,210,255,.55)", "rgba(255,150,205,.55)",
  "rgba(180,130,255,.50)", "rgba(255,175,60,.55)",
]);

export const FORMAS = ["rect", "pill", "ellipse", "diamond", "triangle", "hexagon", "star", "arrow"] as const;
export const NOMBRE_FORMA: Record<string, string> = {
  rect: "Rectángulo", pill: "Píldora", ellipse: "Elipse", diamond: "Rombo", triangle: "Triángulo",
  hexagon: "Hexágono", star: "Estrella", arrow: "Flecha",
};

export const ROLES: readonly (readonly [string, string])[] = [
  ["drawn", "A mano"], ["card", "Neutro"], ["module", "Módulo"], ["form", "Entrada"], ["callout", "Llamada"],
  ["deliverable", "Entregable"], ["trigger", "Disparador"], ["agent", "Agente"], ["risk", "Riesgo"],
  ["nota", "Nota"], ["sticky", "Sutil"],
];
export const nombreRol = (r: string) => ROLES.find((p) => p[0] === r)?.[1] ?? r;

export const FAMILIAS: readonly { id: string; nombre: string }[] = [
  { id: "montserrat", nombre: "Montserrat" }, { id: "roboto-slab", nombre: "Roboto Slab" },
  { id: "caveat", nombre: "Caveat" }, { id: "jetbrains-mono", nombre: "JetBrains Mono" },
  { id: "cormorant", nombre: "Cormorant Garamond" },
];
export const PESOS: Record<string, number[]> = {
  montserrat: [300, 400, 500, 600, 700, 800, 900],
  "roboto-slab": [300, 400, 500, 600, 700, 800, 900],
  caveat: [400, 500, 600, 700],
  "jetbrains-mono": [300, 400, 500, 600, 700, 800],
  cormorant: [300, 400, 500, 600, 700],
};

export const TINTES = ["neutro", "morado", "ambar", "verde", "azul", "rosa", "rojo"] as const;
export const RUTAS: readonly (readonly [string, string])[] = [["ortogonal", "Codos"], ["recta", "Recta"], ["curva", "Curva"]];
export const CLASES: readonly (readonly [string, string])[] = [["flujo", "Flujo"], ["agente", "Agente"], ["fragil", "Frágil"], ["hueco", "Hueco"]];
export const PUNTAS: readonly (readonly [string, string])[] = [
  ["ninguna", "Ninguna"], ["flecha", "Flecha"], ["triangulo", "Triángulo"], ["rombo", "Rombo"], ["circulo", "Círculo"], ["barra", "Barra"],
];
export const ESTILOS_LINEA: readonly (readonly [string, string])[] = [["solid", "Sólido"], ["dashed", "Guiones"], ["dotted", "Puntos"]];
export const GROSORES_TINTA = [3, 6, 12] as const;
export const ALINEACIONES: readonly (readonly [string, string])[] = [["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]];

export const TAMANO_MIN = 6;
export const TAMANO_MAX = 400;
export const TAMANO_INICIAL = 20;
