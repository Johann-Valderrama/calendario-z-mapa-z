import { el, crear } from "../modelo";
import type { Captura, Herramienta, Lienzo, Punto, Rect } from "../lienzo";
import { ponerAqui } from "../edicion";
import { abrirEditor, medidorTexto } from "../editor-texto";
import { FLECHAS, capturaConectar, pulsarSeleccion } from "../seleccion";
import { ponerFantasma } from "../superposiciones";
import { GRUPOS, HERRAMIENTAS, cajaDeCreacion, normalizar, type DefHerramienta } from "./catalogo";
import { cursorDe } from "./cursores";
import { capturaTinta } from "./tinta-captura";


const TOQUE: Record<string, "nota" | "tabla" | "codigo" | "embed"> = { sticky: "nota", table: "tabla", code: "codigo", embed: "embed" };

export function crearArrastrando(l: Lienzo, id: string, arrastrada: Rect, inicio: Punto): string {
  const r = cajaDeCreacion(id, arrastrada, inicio);
  const z = l.zSiguiente;
  const nuevo = id === "section" ? crear.seccion(r)
    : id === "text" ? crear.textoLibre({ x: r.x, y: r.y }, z, "", medidorTexto, r.width)
    : crear.figura(id, r, z);
  l.ponerHerramienta("seleccionar");
  l.editar("crear", (els) => [...els, nuevo]);
  l.seleccion.poner([el.id(nuevo)]);
  abrirEditor(l, el.id(nuevo));
  return el.id(nuevo);
}

function capturaArrastre(l: Lienzo, id: string, a: Punto): Captura {
  const figura = id === "section" ? "rect" : id;
  const ver = (b: Punto) => ponerFantasma(l, { figura, rect: normalizar(a, b) });
  ver(a);
  return {
    cursor: cursorDe(id),
    mover(ev) { ver(ev.mundo); },
    soltar(ev) { ponerFantasma(l, null); crearArrastrando(l, id, normalizar(a, ev.mundo), a); },
    cancelar() { ponerFantasma(l, null); },
  };
}

function pulsarDe(d: DefHerramienta): Herramienta["pulsar"] {
  switch (d.clase) {
    case "toque": return (ev, l) => {
      if (ev.boton !== 0) return null;
      ponerAqui(l, TOQUE[d.id], ev.mundo);
      return {};
    };
    case "arrastre": return (ev, l) => (ev.boton === 0 ? capturaArrastre(l, d.id, ev.mundo) : null);
    case "flecha": return (ev, l) => {
      if (ev.boton !== 0) return null;
      const e = l.elementoEn(ev.mundo);
      return e ? capturaConectar(l, el.id(e), null, ev.mundo, FLECHAS[d.id]) : null;
    };
    case "tinta": return (ev, l) => (ev.boton === 0 ? capturaTinta(l, ev, { marcador: d.id === "highlighter" }) : null);
    case "puntero": return d.id === "image" ? pulsarSeleccion : undefined;
    default: return undefined;
  }
}

const GRUPO_DE: Record<string, string> = Object.fromEntries(GRUPOS.flatMap((g) => g.items.map((i) => [i, g.id])));

export function herramientasDeCrear(): Herramienta[] {
  return HERRAMIENTAS.filter((d) => d.id !== "seleccionar" && d.id !== "eraser").map((d) => ({
    id: d.id, nombre: d.nombre, tecla: d.tecla ? d.tecla.toLowerCase() : undefined,
    grupo: GRUPO_DE[d.id], orden: d.orden, cursor: cursorDe(d.id), pulsar: pulsarDe(d),
  }));
}
