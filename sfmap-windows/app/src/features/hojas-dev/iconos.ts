import { interiorDe } from "../barra-contextual/iconos";
import { cargarImagen, guardarPng, lienzoNuevo, resolverRuta, unir, type Entorno } from "./salida";

export const NOMBRES_HOJA_ICONOS: readonly string[] = [
  "alFondo", "alFrente", "basura", "candado", "candadoAbierto", "carpeta", "carpetaAbierta", "carpetaMas", "lienzo", "lienzoMas",
  "equis", "chevronAbajo", "chevronArriba", "chevronDerecha", "chincheta", "circulo", "codigo", "colorTexto", "compilar", "conector",
  "contornoIcono", "cuadrado", "cursiva", "cursor", "descargar", "documentos", "deshacer", "destello", "duplicar", "embed",
  "encuadrar", "enlace", "engrane", "panel", "esquina", "estrella", "figuras", "flechaFigura", "fondoCuadricula", "fondoLiso",
  "fondoPuntos", "goma", "hexagono", "imagen", "interrogacion", "lapiz", "luna", "lupa", "mano", "marcador", "mas", "menos",
  "negrita", "nota", "pildora", "puntos", "recargar", "recortar", "rehacer", "rellenoIcono", "resaltar", "rombo", "seccion", "sol",
  "subrayado", "tabla", "textoT", "tresPuntos", "triangulo",
  "alinear:left", "alinear:center", "alinear:right", "grosor:2", "grosor:7", "grosor:20",
  "linea:solid", "linea:dashed", "linea:dotted", "ruta:ortogonal", "ruta:recta", "ruta:curva",
  "punta:ninguna", "punta:flecha", "punta:triangulo", "punta:rombo", "punta:circulo", "punta:barra",
  "clase:flujo", "clase:agente", "clase:fragil", "clase:hueco",
];

const DOCUMENTOS =
  '<path d="M7,3L14,3L19,8L19,21L7,21Z"/><path d="M14,3L14,8L19,8"/><path d="M10,12L16,12"/><path d="M10,16L16,16"/>';

export const interiorHoja = (nombre: string): string => (nombre === "documentos" ? DOCUMENTOS : interiorDe(nombre));

const svgDe = (nombre: string, lado: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${lado}" height="${lado}" fill="none" stroke="#000" ` +
  `stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" color="#000">${interiorHoja(nombre)}</svg>`;

export const LADO_CELDA = 76;
export const ALTO_ETIQUETA = 16;
export const COLUMNAS = 8;
export const CAJA = 44;
export const ESCALA_HOJA = 2;

export interface MedidasHoja { ancho: number; alto: number; filas: number }

export function medidasHoja(n: number): MedidasHoja {
  const filas = Math.ceil(n / COLUMNAS);
  return { ancho: COLUMNAS * LADO_CELDA, alto: filas * (LADO_CELDA + ALTO_ETIQUETA), filas };
}

export function cajaDeCelda(i: number): { x: number; y: number; ancho: number; alto: number } {
  const fila = Math.floor(i / COLUMNAS);
  return {
    x: (i % COLUMNAS) * LADO_CELDA + (LADO_CELDA - CAJA) / 2,
    y: fila * (LADO_CELDA + ALTO_ETIQUETA) + 24,
    ancho: CAJA,
    alto: CAJA,
  };
}

const FUENTE_ETIQUETA = '8px -apple-system, "Segoe UI", system-ui, sans-serif';

export async function pintarHojaIconos(nombres: readonly string[] = NOMBRES_HOJA_ICONOS): Promise<HTMLCanvasElement> {
  const { ancho, alto } = medidasHoja(nombres.length);
  const { canvas, ctx } = lienzoNuevo(ancho * ESCALA_HOJA, alto * ESCALA_HOJA);
  ctx.scale(ESCALA_HOJA, ESCALA_HOJA);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ancho, alto);
  if (document.fonts) await document.fonts.ready;
  const imagenes = await Promise.all(
    nombres.map((n) => cargarImagen(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgDe(n, CAJA * ESCALA_HOJA))}`)),
  );
  ctx.font = FUENTE_ETIQUETA;
  ctx.textBaseline = "alphabetic";
  nombres.forEach((nombre, i) => {
    const c = cajaDeCelda(i);
    ctx.strokeStyle = "rgba(140,38,242,0.20)";
    ctx.lineWidth = 1;
    ctx.strokeRect(c.x, c.y, c.ancho, c.alto);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(c.x + c.ancho / 2, c.y);
    ctx.lineTo(c.x + c.ancho / 2, c.y + c.alto);
    ctx.moveTo(c.x, c.y + c.alto / 2);
    ctx.lineTo(c.x + c.ancho, c.y + c.alto / 2);
    ctx.stroke();
    ctx.drawImage(imagenes[i], c.x, c.y, c.ancho, c.alto);
    ctx.fillStyle = "#555";
    const celda = Math.floor(i / COLUMNAS) * (LADO_CELDA + ALTO_ETIQUETA);
    ctx.fillText(nombre, (i % COLUMNAS) * LADO_CELDA + (LADO_CELDA - ctx.measureText(nombre).width) / 2, celda + 80);
  });
  return canvas;
}

export async function ejecutarIconos(valores: Record<string, string>, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const salida = valores.salida ? resolverRuta(await entorno.cwd(), valores.salida) : unir(await entorno.temporal(), "iconos.png");
  const canvas = await pintarHojaIconos();
  await guardarPng(entorno, salida, canvas);
  return { lineas: [], errores: [`hoja: ${NOMBRES_HOJA_ICONOS.length} iconos → ${salida}`] };
}

