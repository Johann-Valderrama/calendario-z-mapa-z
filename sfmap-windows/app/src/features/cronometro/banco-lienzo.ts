import { caja, Lienzo, registrarFondo } from "../lienzo";
import { conElementos, el, type Documento, type Elemento } from "../modelo";
import { tope } from "../modo-clase";
import { reruteaTodo, rerutear } from "../ruteo-conector";
import { imantar } from "../seleccion";
import { pintarFondo, SOMBRA_FIGURA } from "../tema";
import type { AjusteDePintor, Banco, ElementoMedible } from "./cronometro";

const ANCHO = 1600;
const ALTO = 1000;

export interface ModoClaseMedible {
  entrar(tope: number): void;
  revelarTodo(): void;
  salir(): void;
}

export interface BancoLienzo extends Banco {
  cerrar(): void;
}

type SombraEditable = { dx: number; dy: number; blur: number; color: string };

function lienzoFuera(): Lienzo {
  const canvas = document.createElement("canvas");
  canvas.getContext("2d", { willReadFrequently: true });
  const l = new Lienzo(canvas);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(ANCHO * dpr);
  canvas.height = Math.round(ALTO * dpr);
  l.camara.tamano(ANCHO, ALTO);
  return l;
}

const sinTextoLigado = (e: Elemento): Elemento => {
  if (el.tipo(e) !== "shape" || !Array.isArray(e.text)) return e;
  const { text: _, ...resto } = e;
  return resto as Elemento;
};

export async function crearBancoLienzo(nombre: string, documento: Documento, modoClase: ModoClaseMedible): Promise<BancoLienzo> {
  const l = lienzoFuera();
  const vacio = lienzoFuera();
  l.cargarDocumento(documento);
  l.encuadrar(l.elementos.map((e) => el.id(e)));
  const imagenes = l.elementos.filter((e) => el.tipo(e) === "image" && typeof e.src === "string").map((e) => e.src as string);
  await l.imagenes.precargar(imagenes);
  await vacio.imagenes.precargar(imagenes);
  if (document.fonts) await document.fonts.ready;

  const sincronizar = () => {
    vacio.camara.x = l.camara.x;
    vacio.camara.y = l.camara.y;
    vacio.camara.zoom = l.camara.zoom;
  };
  sincronizar();

  const elementos: ElementoMedible[] = l.elementos.map((e) => ({
    id: el.id(e), tipo: el.tipo(e), desdeId: el.desdeId(e) ?? null, hastaId: el.hastaId(e) ?? null,
  }));

  const conSombrasApagadas = (f: () => void) => {
    const s = SOMBRA_FIGURA as unknown as SombraEditable;
    const antes = { ...s };
    Object.assign(s, { dx: 0, dy: 0, blur: 0, color: "rgba(0,0,0,0)" });
    try { f(); } finally { Object.assign(s, antes); }
  };

  const conTextoLigadoApagado = (f: () => void) => {
    const base = l.documento;
    l.cargarDocumento(conElementos(base, l.elementos.map(sinTextoLigado)));
    try { f(); } finally { l.cargarDocumento(base); }
  };

  const enClase = (f: () => void) => {
    modoClase.entrar(tope(l.elementos));
    modoClase.revelarTodo();
    try { f(); } finally { modoClase.salir(); }
  };

  const ajustes: Record<AjusteDePintor, (f: () => void) => void> = {
    sinSombras: conSombrasApagadas,
    sinTexto: conTextoLigadoApagado,
    modoClase: enClase,
  };

  const calentar = () => {
    for (let i = 0; i < 4; i++) {
      l.cuadro();
      vacio.cuadro();
      conSombrasApagadas(() => l.cuadro());
      conTextoLigadoApagado(() => l.cuadro());
      enClase(() => l.cuadro());
    }
  };
  calentar();

  return {
    nombre,
    elementos,
    reloj: () => performance.now(),
    pintar: () => { l.cuadro(); },
    pintarVacio(fondo) {
      const quitar = registrarFondo((ctx, info) => pintarFondo(ctx, info, fondo));
      try { vacio.cuadro(); } finally { quitar(); }
    },
    conAjuste: (ajuste, f) => ajustes[ajuste](f),
    imantar(id) {
      const e = l.porId(id);
      const c = e ? caja(e) : { x: 0, y: 0, width: 0, height: 0 };
      imantar({ ...c, x: c.x + 7, y: c.y + 3 }, l.elementos, 1, new Set([id]));
    },
    rerutear(movidos, rapido) { rerutear(l.elementos, movidos, { rapido }); },
    reruteaTodo() { reruteaTodo(l.elementos); },
    fijarZoom(zoom) {
      l.camara.zoom = zoom;
      sincronizar();
    },
    cerrar() {
      l.destruir();
      vacio.destruir();
    },
  };
}
