import { registrarGesto, type Lienzo } from "../lienzo";

type Oyente = (l: Lienzo) => void;
interface Concentrador { oyentes: Set<Oyente>; quitar: () => void }

const UMBRAL_PX = 4;
const concentradores = new WeakMap<Lienzo, Concentrador>();

function crear(lienzo: Lienzo): Concentrador {
  let tocado: { id: number; x: number; y: number } | null = null;
  const c: Concentrador = { oyentes: new Set(), quitar: () => undefined };
  const quitarGesto = registrarGesto({
    id: "enlaces:quieto",
    prioridad: 5000,
    pulsar(ev, l) {
      tocado = null;
      if (ev.boton !== 0 || l.herramienta !== "seleccionar" || !l.elementoEn(ev.mundo)) return null;
      tocado = { id: ev.idPuntero, x: ev.pantalla.x, y: ev.pantalla.y };
      return null;
    },
  });
  const alSoltar = (pe: PointerEvent) => {
    const t = tocado;
    if (!t || pe.pointerId !== t.id) return;
    tocado = null;
    const r = lienzo.canvas.getBoundingClientRect();
    if (Math.hypot(pe.clientX - r.left - t.x, pe.clientY - r.top - t.y) > UMBRAL_PX) return;
    for (const f of [...c.oyentes]) f(lienzo);
  };
  window.addEventListener("pointerup", alSoltar, true);
  c.quitar = () => { quitarGesto(); window.removeEventListener("pointerup", alSoltar, true); };
  return c;
}

export function alSoltarQuieto(lienzo: Lienzo, f: Oyente): () => void {
  const c = concentradores.get(lienzo) ?? crear(lienzo);
  concentradores.set(lienzo, c);
  c.oyentes.add(f);
  return () => {
    c.oyentes.delete(f);
    if (c.oyentes.size > 0) return;
    c.quitar();
    concentradores.delete(lienzo);
  };
}
