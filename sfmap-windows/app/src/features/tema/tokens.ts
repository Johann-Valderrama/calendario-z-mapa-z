
export interface Trazo { color: string; grosor: number; estilo: string }
export interface EstiloRol { relleno: string; trazo: Trazo; radio: number; sombra: boolean }
export interface Tinte { relleno: string; filo: string; etiqueta: string }
export interface Bisel { top: string; mid: string; bot: string; borde: string; filoAlto: string; rim: string }
export interface Cromo {
  bisel: Bisel;
  filoSurco: string;
  acentoSuave: string;
  hover: string;
  globo: { fondo: string; letra: string; tecla: string };
}

export interface Tema {
  nombre: "claro" | "oscuro";
  lienzo: string;
  reticula: string;
  acento: string;
  seleccion: string;
  tituloTexto: string;
  cuerpoTexto: string;
  pieTexto: string;
  chipTexto: string;
  tinta: string;
  oro: string;
  roles: Record<string, EstiloRol>;
  aristas: Record<string, Trazo>;
  tintes: Record<string, Tinte>;
  cromo: Cromo;
}

const TRANSPARENTE = "rgba(0,0,0,0)";
const rol = (relleno: string, borde: string, grosor: number, radio: number, sombra = false): EstiloRol =>
  ({ relleno, trazo: { color: borde, grosor, estilo: "solid" }, radio, sombra });
const arista = (color: string, grosor: number, estilo: "solid" | "dashed"): Trazo => ({ color, grosor, estilo });
const tinte = (relleno: string, filo: string, etiqueta: string): Tinte => ({ relleno, filo, etiqueta });

export const temaClaro: Tema = {
  nombre: "claro",
  lienzo: "#ffffff", reticula: "#eeeef1",
  acento: "#8C27F1", seleccion: "#8C27F1",
  tituloTexto: "#111114", cuerpoTexto: "#3f3f49", pieTexto: "#5c5c68", chipTexto: "#3f3f49",
  tinta: "#1a1a22",
  oro: "#cc7301",
  roles: {
    card: rol("#ffffff", "#c9c9d1", 1.5, 12),
    module: rol("#ffffff", "#c9c9d1", 1.5, 12),
    form: rol("#f0eaff", "#8C27F1", 2, 4),
    callout: rol("#e2d4ff", "#8C27F1", 3.5, 12),
    deliverable: rol("#fff7e8", "#c98a12", 1.5, 4, true),
    trigger: rol("#ffffff", "#c9c9d1", 1.5, 12),
    risk: rol("#fdeaea", "#dc2626", 2.5, 12),
    agent: rol("#f0eaff", "#8C27F1", 2.5, 12),
    tray: rol("#f7f7f9", "#e4e4e8", 1, 20),
    sticky: rol("#faf7ff", "#e4e4e8", 1, 6),
    nota: rol("#fff5c2", "#e6cf6a", 1, 6),
    sensor: rol("#f1f3f8", "#8a8d9c", 1.5, 6),
    widget: rol("#fbfbfd", "#8a8d9c", 1.5, 10),
    drawn: rol(TRANSPARENTE, "#3a3a44", 2.5, 12),
  },
  aristas: {
    flujo: arista("#9a9aa6", 2, "solid"),
    agente: arista("#8C27F1", 3, "dashed"),
    fragil: arista("#c98a12", 3, "dashed"),
    hueco: arista("#c4c4cc", 1.5, "dashed"),
    expuesto: arista("#dc2626", 3.5, "solid"),
    lab: arista("#2f6fd6", 2.5, "dashed"),
  },
  tintes: {
    neutro: tinte("#f7f7f9", "#dcdce2", "#6a6a76"),
    morado: tinte("#f6f0ff", "#c9a8f5", "#7126c4"),
    ambar: tinte("#fff7e8", "#d99a1f", "#9a6206"),
    verde: tinte("#eefaf3", "#94d3b0", "#11734a"),
    azul: tinte("#eef4ff", "#9dbcf0", "#1b4fa8"),
    rosa: tinte("#fff0f6", "#f0a6c4", "#a41d5c"),
    rojo: tinte("#fdeeee", "#eda2a2", "#a52020"),
  },
  cromo: {
    bisel: { top: "#fbfbfd", mid: "#f3f3f6", bot: "#eaeaef", borde: "#d2d2d9", filoAlto: "#ffffff", rim: "rgba(255,255,255,0.85)" },
    filoSurco: "rgba(255,255,255,0.9)",
    acentoSuave: "#8C27F11f",
    hover: "rgba(0,0,0,0.05)",
    globo: { fondo: "#1a1b23", letra: "#f4f4f8", tecla: "rgba(255,255,255,0.16)" },
  },
};

export const temaOscuro: Tema = {
  nombre: "oscuro",
  lienzo: "#0a0b10", reticula: "#16171f",
  acento: "#8C27F1", seleccion: "#8C27F1",
  tituloTexto: "#f6f7fb", cuerpoTexto: "#c3c7d4", pieTexto: "#9599a6", chipTexto: "#c3c7d4",
  tinta: "#eceef6",
  oro: "#ff9101",
  roles: {
    card: rol("#12131b", "#33343f", 1.5, 12),
    module: rol("#12131b", "#33343f", 1.5, 12),
    form: rol("#1d1733", "#8C27F1", 2, 4),
    callout: rol("#2a1d4d", "#8C27F1", 3.5, 12),
    deliverable: rol("#241c0d", "#ff9101", 1.5, 4, true),
    trigger: rol("#12131b", "#33343f", 1.5, 12),
    risk: rol("#2a1416", "#ef4444", 2.5, 12),
    agent: rol("#1d1733", "#8C27F1", 2.5, 12),
    tray: rol("#101119", "#26272f", 1, 20),
    sticky: rol("#181528", "#26272f", 1, 6),
    nota: rol("#332b0e", "#7a6a24", 1, 6),
    sensor: rol("#14161f", "#4a4d5e", 1.5, 6),
    widget: rol("#0d0f17", "#4a4d5e", 1.5, 10),
    drawn: rol(TRANSPARENTE, "#c8c9d4", 2.5, 12),
  },
  aristas: {
    flujo: arista("#6a6c7c", 2, "solid"),
    agente: arista("#9d3cf5", 3, "dashed"),
    fragil: arista("#ffac3d", 3, "dashed"),
    hueco: arista("#3a3b47", 1.5, "dashed"),
    expuesto: arista("#ff5a5a", 3.5, "solid"),
    lab: arista("#6fa2ff", 2.5, "dashed"),
  },
  tintes: {
    neutro: tinte("#15161d", "#2f313c", "#9a9cab"),
    morado: tinte("#1b1330", "#8C27F1", "#c79cff"),
    ambar: tinte("#241c0d", "#ff9101", "#ffb64d"),
    verde: tinte("#0f2019", "#2c6a4c", "#6fd3a4"),
    azul: tinte("#111a2c", "#2f5490", "#8fb4f5"),
    rosa: tinte("#26121c", "#8a3a63", "#f095bd"),
    rojo: tinte("#261314", "#8c3a3a", "#f09a9a"),
  },
  cromo: {
    bisel: { top: "#24242b", mid: "#16161c", bot: "#0d0d12", borde: "#2c2c34", filoAlto: "#42424c", rim: "rgba(255,255,255,0.1)" },
    filoSurco: "rgba(66,66,76,0.45)",
    acentoSuave: "#a95cff33",
    hover: "rgba(255,255,255,0.07)",
    globo: { fondo: "#e9eaf2", letra: "#15161d", tecla: "rgba(0,0,0,0.1)" },
  },
};
