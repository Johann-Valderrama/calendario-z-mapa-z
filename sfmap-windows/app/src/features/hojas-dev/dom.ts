import { cargarImagen, lienzoNuevo } from "./salida";

const XHTML = "http://www.w3.org/1999/xhtml";
const ESPERA_FUENTES_MS = 400;
const URL_EN_CSS = /url\(\s*(['"]?)(?!data:|#)([^)'"]+?)\1\s*\)/g;

const MIME: Record<string, string> = {
  woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp",
};

export const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function conservarAlmacen(): () => void {
  const copia = Object.entries(localStorage);
  return () => {
    localStorage.clear();
    for (const [k, v] of copia) localStorage.setItem(k, v);
  };
}

const aBase64 = (bytes: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

async function comoDatos(url: string, base: string): Promise<string | null> {
  try {
    const abs = new URL(url, base).href;
    const r = await fetch(abs);
    if (!r.ok) return null;
    const ext = abs.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? "";
    const tipo = r.headers.get("content-type")?.split(";")[0] || MIME[ext] || "application/octet-stream";
    return `data:${tipo};base64,${aBase64(new Uint8Array(await r.arrayBuffer()))}`;
  } catch {
    return null;
  }
}

async function incrustarUrls(css: string, base: string, cache: Map<string, string | null>): Promise<string> {
  const pendientes = new Set<string>();
  for (const m of css.matchAll(URL_EN_CSS)) pendientes.add(m[2]);
  await Promise.all([...pendientes].map(async (u) => {
    if (!cache.has(u)) cache.set(u, await comoDatos(u, base));
  }));
  return css.replace(URL_EN_CSS, (todo, _q, u: string) => {
    const d = cache.get(u);
    return d ? `url("${d}")` : todo;
  });
}

async function hojasDeEstilo(cache: Map<string, string | null>): Promise<string> {
  const trozos: string[] = [];
  for (const hoja of Array.from(document.styleSheets)) {
    let reglas: string;
    try {
      reglas = Array.from(hoja.cssRules).map((r) => r.cssText).join("\n");
    } catch {
      continue;
    }
    trozos.push(await incrustarUrls(reglas, hoja.href ?? document.baseURI, cache));
  }
  return trozos.join("\n");
}

function sustituirLienzos(origen: Element, copia: Element, reemplazos: ReadonlyMap<Element, HTMLCanvasElement>): void {
  const a = origen.querySelectorAll("canvas"), b = copia.querySelectorAll("canvas");
  a.forEach((c, i) => {
    const fuente = reemplazos.get(c) ?? c;
    const caja = c.getBoundingClientRect();
    const img = document.createElementNS(XHTML, "img") as HTMLImageElement;
    for (const at of Array.from(c.attributes)) if (at.name !== "width" && at.name !== "height") img.setAttribute(at.name, at.value);
    const medida = reemplazos.has(c) ? `width:${fuente.width}px;height:${fuente.height}px` : `width:${caja.width}px;height:${caja.height}px`;
    img.setAttribute("style", `${c.getAttribute("style") ?? ""};${medida}`);
    try { img.setAttribute("src", fuente.toDataURL("image/png")); } catch { }
    b[i].replaceWith(img);
  });
}

function fijarValores(origen: Element, copia: Element): void {
  const a = origen.querySelectorAll("input,textarea"), b = copia.querySelectorAll("input,textarea");
  a.forEach((x, i) => {
    const v = (x as HTMLInputElement).value;
    if (b[i].tagName === "TEXTAREA") b[i].textContent = v; else b[i].setAttribute("value", v);
  });
}

export async function capturarDom(ancho: number, alto: number, reemplazos: ReadonlyMap<Element, HTMLCanvasElement> = new Map()): Promise<HTMLCanvasElement> {
  if (document.fonts) await document.fonts.ready;
  const raiz = document.documentElement;
  const cache = new Map<string, string | null>();
  const css = await hojasDeEstilo(cache);
  const copia = raiz.cloneNode(true) as Element;
  sustituirLienzos(raiz, copia, reemplazos);
  fijarValores(raiz, copia);
  copia.querySelectorAll("script,link,iframe,webview").forEach((n) => n.remove());
  for (const img of Array.from(copia.querySelectorAll("img"))) {
    const src = img.getAttribute("src");
    if (!src || src.startsWith("data:")) continue;
    const d = await comoDatos(src, document.baseURI);
    if (d) img.setAttribute("src", d);
  }
  const estilos = document.createElementNS(XHTML, "style");
  estilos.textContent = css;
  const cuerpo = new XMLSerializer().serializeToString(copia);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}"><foreignObject x="0" y="0" width="${ancho}" height="${alto}">`
    + `<div xmlns="${XHTML}" style="width:${ancho}px;height:${alto}px;overflow:hidden">${new XMLSerializer().serializeToString(estilos)}${cuerpo}</div></foreignObject></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await cargarImagen(url);
  await dormir(ESPERA_FUENTES_MS);
  const img = await cargarImagen(url);
  const { canvas, ctx } = lienzoNuevo(ancho, alto);
  ctx.drawImage(img, 0, 0);
  return canvas;
}
