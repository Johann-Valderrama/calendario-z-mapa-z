import { invoke } from "@tauri-apps/api/core";
import { crear, el, type Elemento } from "../modelo";
import type { Lienzo, Punto } from "../lienzo";
import { medidorCanvas } from "./medidor";
import { borrar, pegarElementos } from "./operaciones";

export const TIPO_SFMAP = "web application/vnd.sfmap.elementos+json";

export function paqueteDeCopia(sel: readonly Elemento[]): { json: string; plano: string | null } | null {
  if (sel.length === 0) return null;
  const json = JSON.stringify({ sfmap: 1, elements: sel });
  if (sel.length === 1) {
    const t = el.tipo(sel[0]);
    if (t === "code" || t === "text") {
      const plano = t === "code" ? sel[0].code : sel[0].text;
      if (typeof plano === "string" && plano !== "") return { json, plano };
    }
  }
  return { json, plano: null };
}

export function elementosDeTexto(s: string): Elemento[] | null {
  let j: unknown;
  try { j = JSON.parse(s); } catch { return null; }
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  const o = j as Record<string, unknown>;
  if (o.sfmap === undefined || !Array.isArray(o.elements)) return null;
  return o.elements.filter((e): e is Elemento =>
    !!e && typeof e === "object" && !Array.isArray(e) && typeof (e as Elemento).id === "string" && typeof (e as Elemento).type === "string");
}

let memoria: { json: string; plano: string | null } | null = null;

export function seleccionados(l: Lienzo): Elemento[] {
  return l.elementos.filter((e) => l.seleccion.tiene(el.id(e)));
}

export async function copiar(l: Lienzo): Promise<boolean> {
  const p = paqueteDeCopia(seleccionados(l));
  if (!p) return false;
  memoria = p;
  const blob = (s: string) => new Blob([s], { type: "text/plain" });
  try {
    if (p.plano !== null && typeof ClipboardItem !== "undefined") {
      try {
        await navigator.clipboard.write([new ClipboardItem({
          "text/plain": blob(p.plano), [TIPO_SFMAP]: new Blob([p.json], { type: TIPO_SFMAP.slice(4) }),
        })]);
        return true;
      } catch { await navigator.clipboard.writeText(p.plano); return true; }
    }
    await navigator.clipboard.writeText(p.json);
    return true;
  } catch {
    return false;
  }
}

export async function cortar(l: Lienzo): Promise<void> {
  if (l.seleccion.vacia) return;
  await copiar(l);
  borrarSeleccion(l);
}

export function borrarSeleccion(l: Lienzo): void {
  if (l.seleccion.vacia) return;
  const sel = new Set(l.seleccion.conjunto);
  l.editar("eliminar", (els) => borrar(els, sel));
  l.seleccion.limpiar();
}

export function puntoDePegado(l: Lienzo): Punto {
  return l.puntero?.mundo ?? l.camara.aMundo({ x: l.camara.ancho / 2, y: l.camara.alto / 2 });
}

const aDataUrl = (b: Blob) => new Promise<string>((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => mal(r.error);
  r.readAsDataURL(b);
});

export interface Contenido { imagen?: Blob; sfmap?: string; texto?: string }

export type Eleccion =
  | { tipo: "imagen"; imagen: Blob }
  | { tipo: "sfmap"; elementos: Elemento[] }
  | { tipo: "texto"; texto: string };

const conTexto = (s: string | undefined): string | undefined => (s === "" ? undefined : s);

function conMemoria(c: Contenido): Contenido {
  if (c.sfmap === undefined && memoria && c.texto !== undefined && c.texto === memoria.plano) return { ...c, sfmap: memoria.json };
  return c;
}

export function contenidoDeEvento(dt: DataTransfer | null): Contenido {
  if (!dt) return conMemoria({});
  const out: Contenido = {};
  for (const it of Array.from(dt.items ?? [])) {
    if (it.kind === "file" && it.type.startsWith("image/")) { out.imagen = it.getAsFile() ?? undefined; if (out.imagen) break; }
  }
  if (!out.imagen) out.imagen = Array.from(dt.files ?? []).find((f) => f.type.startsWith("image/"));
  out.sfmap = conTexto(dt.getData(TIPO_SFMAP)) ?? conTexto(dt.getData(TIPO_SFMAP.slice(4)));
  out.texto = conTexto(dt.getData("text/plain"));
  return conMemoria(out);
}

export function elegir(c: Contenido): Eleccion | null {
  if (c.imagen) return { tipo: "imagen", imagen: c.imagen };
  const propios = c.sfmap !== undefined ? elementosDeTexto(c.sfmap) : null;
  const del = propios ?? (c.texto !== undefined ? elementosDeTexto(c.texto) : null);
  if (del) return { tipo: "sfmap", elementos: del };
  if (c.texto === undefined || c.texto === "") return null;
  return { tipo: "texto", texto: c.texto };
}

const ascii = (b: Uint8Array, i: number, n: number): string => String.fromCharCode(...b.subarray(i, i + n));

export const mimeDe = (b: Uint8Array): string =>
  b[0] === 0x89 && b[1] === 0x50 ? "image/png"
    : b[0] === 0x42 && b[1] === 0x4d ? "image/bmp"
    : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg"
    : ascii(b, 0, 3) === "GIF" ? "image/gif"
    : ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP" ? "image/webp"
    : ascii(b, 4, 4) === "ftyp" ? "image/heic"
    : "image/tiff";

async function leerNativo(): Promise<Contenido> {
  try {
    const [texto, bytes] = await Promise.all([
      invoke<string | null>("portapapeles_texto"),
      invoke<ArrayBuffer>("portapapeles_imagen"),
    ]);
    const out: Contenido = { texto: conTexto(texto ?? undefined) };
    if (bytes.byteLength > 0) {
      const u = new Uint8Array(bytes);
      out.imagen = new Blob([u], { type: mimeDe(u) });
    }
    return conMemoria(out);
  } catch {
    return memoria ? { sfmap: memoria.json, texto: memoria.plano ?? memoria.json } : {};
  }
}

async function pegarContenido(l: Lienzo, c: Contenido, en?: Punto): Promise<"imagen" | "sfmap" | "texto" | null> {
  const centro = en ?? puntoDePegado(l);
  const e = elegir(c);
  if (!e) return null;

  if (e.tipo === "imagen") {
    let natural: { width: number; height: number };
    let src: string;
    try {
      const bmp = await createImageBitmap(e.imagen);
      natural = { width: bmp.width, height: bmp.height };
      bmp.close();
      src = await aDataUrl(e.imagen);
    } catch { return null; }
    const nueva = crear.imagen(centro, src, natural, l.zSiguiente, "imagen pegada");
    l.editar("pegar imagen", (els) => [...els, nueva]);
    l.seleccion.poner([el.id(nueva)]);
    return "imagen";
  }

  if (e.tipo === "sfmap") {
    if (e.elementos.length === 0) return null;
    let nuevos: string[] = [];
    l.editar("pegar", (els) => {
      const r = pegarElementos(els, e.elementos, centro);
      nuevos = r.nuevos;
      return r.els;
    });
    l.seleccion.poner(nuevos);
    return "sfmap";
  }

  const t = crear.textoLibre(centro, l.zSiguiente, e.texto, medidorCanvas, 420);
  l.editar("pegar", (els) => [...els, t]);
  l.seleccion.poner([el.id(t)]);
  return "texto";
}

export async function pegar(l: Lienzo, en?: Punto): Promise<"imagen" | "sfmap" | "texto" | null> {
  return pegarContenido(l, await leerNativo(), en);
}

export function pegarDeEvento(l: Lienzo, ev: ClipboardEvent): Promise<"imagen" | "sfmap" | "texto" | null> | null {
  const t = ev.target;
  if (t instanceof HTMLElement && (t.isContentEditable || t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return null;
  ev.preventDefault();
  return pegarContenido(l, contenidoDeEvento(ev.clipboardData));
}
