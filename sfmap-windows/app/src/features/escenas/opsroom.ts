import type { Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { centroMarca, type Puertas } from "../enlaces";
import { panelDocumentoDe } from "../panel-documento";
import { DOBLE_CLIC_S } from "../seleccion";
import { aVista, centroCaja, cargar, luego, ultimo } from "./comun";
import { clicLienzo } from "./conductor";
import { Cuenta, traza } from "./traza";

type ConPuertas = { __sfmapEnlaces?: { puertas: Puertas } };

function nodo(id: string, x: number, liga: string | null, rol = "card"): Elemento {
  const o: Elemento = {
    id, type: "shape", shape: "rect", role: rol, x, y: 0, width: 220, height: 110, rotation: 0, zIndex: 1, opacity: 1,
    locked: false, version: 1, createdAt: 0, updatedAt: 0,
  };
  if (liga) o.link = liga;
  return o;
}

export function capturarEnlaces(recibido: string[]): () => void {
  const p = (window as unknown as ConPuertas).__sfmapEnlaces?.puertas;
  if (!p) return () => undefined;
  const antes = { ...p };
  Object.assign(p, {
    existePagina: () => true,
    abrirPagina: async (id: string) => { recibido.push(`page:${id}`); return true; },
    abrirUrl: async (url: string) => { recibido.push(url); },
    abrirDocumento: (ruta: string) => { recibido.push(`doc:${ruta}`); },
    abrirApp: async (nombre: string, vista: string | null) => { recibido.push(`app:${nombre}${vista ? `?vista=${vista}` : ""}`); },
  });
  return () => Object.assign(p, antes);
}

export const turno = () => new Promise<void>((r) => luego(0.05, r));
export const pausaClic = () => new Promise<void>((r) => luego(DOBLE_CLIC_S + 0.01, r));

export async function pruebaOpsroom(l: Lienzo): Promise<void> {
  const k = new Cuenta();
  const exigir = (q: string, c: boolean) => k.exigir(q, c);
  cargar(l, [
    nodo("n:doc", 0, "doc:LEEME.md"),
    nodo("n:page", 300, "page:6b9dce83-d426-4025-8d81-e852a670b418"),
    nodo("n:web", 600, "https://ejemplo.com"),
    nodo("n:mudo", 900, null),
  ]);
  l.camara.poner({ x: 560, y: 55, zoom: 1 });
  l.ponerHerramienta("seleccionar");
  l.redibujar();

  const recibido: string[] = [];
  const soltar = capturarEnlaces(recibido);
  const clicEn = async (id: string) => {
    const e = l.porId(id);
    if (!e) return;
    await pausaClic();
    clicLienzo(l, aVista(l, centroMarca(e, l.camara.zoom)));
    await turno();
  };
  try {
    await clicEn("n:doc");
    exigir("clic en la marca de un nodo `doc:` despacha su ruta", ultimo(recibido) === "doc:LEEME.md");
    await clicEn("n:page");
    exigir("clic en la marca de un nodo `page:` despacha su lienzo", ultimo(recibido)?.startsWith("page:") === true);
    await clicEn("n:web");
    exigir("clic en la marca de un nodo web despacha su URL", ultimo(recibido) === new URL("https://ejemplo.com").href);
    const cuantas = recibido.length;
    await clicEn("n:mudo");
    exigir("un nodo sin liga no despacha nada", recibido.length === cuantas);
    const doc = l.porId("n:doc");
    if (doc) {
      await pausaClic();
      clicLienzo(l, aVista(l, centroCaja(doc)));
      await turno();
      exigir("el CUERPO de la caja selecciona, no abre", recibido.length === cuantas && l.seleccion.tiene(el.id(doc)));
    }
  } finally {
    soltar();
  }

  const panel = panelDocumentoDe(l);
  exigir("el panel abre un markdown real del repo", !!panel && await panel.abrirDoc("ejemplo.md"));
  exigir("y DICE que no encontró lo que no existe", !panel || !(await panel.abrirDoc("docs/no-existe-jamas.md")));
  traza(k.cierre("OPSROOM"));
}
