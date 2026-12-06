import { abrir } from "../biblioteca";
import { Camara, CacheImagenes, cajaVisual, dibujarEscena, unionDe, type Rect } from "../lienzo";
import { el, elementos, type Elemento } from "../modelo";
import { limitesPagina } from "../render-pagina";
import { pintarCantoHundido } from "../render-pagina/canto";
import { temaDe, temaPorNombre } from "../tema";
import { guardarPng, lienzoNuevo, resolverRuta, type Entorno } from "../hojas-dev/publico";

export interface Vista {
  ancho: number;
  alto: number;
  centroX: number;
  centroY: number;
  zoom: number;
  tema?: unknown;
  imagenes?: CacheImagenes;
}

export const TOPE_LADO = 12000;
export const FOTO_ANCHO = 1600;
export const FOTO_ALTO = 1000;

export async function pintarPaginaFija(els: readonly Elemento[], v: Vista): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
  const propia = !v.imagenes;
  const imagenes = v.imagenes ?? new CacheImagenes();
  await imagenes.precargar(els.filter((e) => el.tipo(e) === "image" && typeof e.src === "string").map((e) => e.src as string));
  const { canvas, ctx } = lienzoNuevo(v.ancho, v.alto);
  const cam = new Camara({ x: v.centroX, y: v.centroY, zoom: v.zoom }, v.ancho, v.alto);
  cam.zoom = v.zoom;
  const porId = new Map(els.map((e) => [el.id(e), e] as const));
  dibujarEscena(ctx, {
    elementos: els, camara: cam, dpr: 1, tema: v.tema, detalle: false, exportando: true, editandoId: null, imagenes,
    porId: (id) => porId.get(id), redibujar: () => {}, lienzo: null,
  });
  pintarCantoHundido(ctx, v.ancho, v.alto, temaDe(v.tema).nombre === "oscuro");
  if (propia) imagenes.liberar();
  return canvas;
}

const sinEspacios = (s: string) => s.replace(/\s+/g, " ").trim();
const mensaje = (e: unknown) => sinEspacios(e instanceof Error ? e.message : String(e));

type Cronista = { refrescarTodo?: () => unknown };

async function esperarDia(els: readonly Elemento[]): Promise<void> {
  if (!els.some((e) => e.role === "widget")) return;
  const ciclo = (globalThis as { __sfmap?: { ciclo?: Cronista } }).__sfmap?.ciclo;
  try { await ciclo?.refrescarTodo?.(); } catch { }
}

export async function ejecutarFoto(valores: Record<string, string>, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const errores: string[] = [];
  let els: Elemento[];
  try {
    els = elementos((await abrir(valores.id)).documento);
  } catch (e) {
    return { lineas: [`FOTO_ERROR ${mensaje(e)}`], errores };
  }
  await esperarDia(els);
  const salida = resolverRuta(await entorno.cwd(), valores.salida);
  const imagenes = new CacheImagenes();
  const cam = new Camara({}, FOTO_ANCHO, FOTO_ALTO);
  const u = unionDe(els.map((e) => cajaVisual(e)));
  if (u) cam.encuadrar(u);
  const canvas = await pintarPaginaFija(els, { ancho: FOTO_ANCHO, alto: FOTO_ALTO, centroX: cam.x, centroY: cam.y, zoom: cam.zoom, imagenes });
  try {
    await guardarPng(entorno, salida, canvas);
  } catch (e) {
    return { lineas: [`FOTO_ERROR ${mensaje(e)}`], errores };
  }
  const imgs = els.filter((e) => el.tipo(e) === "image");
  const lineas = [`FOTO_OK ${salida} · ${els.length} elementos (${imgs.length} imágenes)`];
  for (const e of imgs) {
    const src = typeof e.src === "string" ? e.src : "(sin src)";
    lineas.push(`FOTO_IMG ${imagenes.obtener(src) ? "OK " : "FALLO"} ${el.id(e)} ${src}`);
  }
  imagenes.liberar();
  return { lineas, errores };
}

export function marcoDe(texto: string | undefined): Rect | null {
  if (!texto) return null;
  const n = texto.split(",").map(Number);
  return n.length === 4 && n.every(Number.isFinite) ? { x: n[0], y: n[1], width: n[2], height: n[3] } : null;
}

export async function ejecutarExport(valores: Record<string, string>, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const errores: string[] = [];
  let els: Elemento[];
  try {
    els = elementos((await abrir(valores.id)).documento);
  } catch (e) {
    return { lineas: [`EXPORT_ERROR ${mensaje(e)}`], errores };
  }
  await esperarDia(els);
  const r = marcoDe(valores.marco) ?? limitesPagina(els);
  if (!r) return { lineas: ["EXPORT_ERROR página vacía"], errores };
  const escala = valores.escala ? Number(valores.escala) : 2;
  const esc = Math.min(escala, TOPE_LADO / Math.max(r.width, r.height));
  const ancho = Math.ceil(r.width * esc), alto = Math.ceil(r.height * esc);
  const salida = resolverRuta(await entorno.cwd(), valores.salida);
  const canvas = await pintarPaginaFija(els, {
    ancho, alto, centroX: r.x + r.width / 2, centroY: r.y + r.height / 2, zoom: esc,
    tema: valores.tema === "oscuro" ? temaPorNombre("oscuro") : undefined,
  });
  try {
    await guardarPng(entorno, salida, canvas);
  } catch (e) {
    return { lineas: [`EXPORT_ERROR ${mensaje(e)}`], errores };
  }
  return { lineas: [`EXPORT_OK ${salida} · ${canvas.width}x${canvas.height} px · ${els.length} elementos`], errores };
}
