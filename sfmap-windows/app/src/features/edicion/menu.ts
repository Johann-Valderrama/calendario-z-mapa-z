import { teclasPara } from "../plataforma";
import { crear, el, type Elemento } from "../modelo";
import { registrarGesto, type Lienzo, type Punto } from "../lienzo";
import { acomodarSeleccion, seOfrece } from "../acomodar";
import { expandirSeleccion } from "../seleccion";
import { temaDe } from "../tema";
import {
  agruparSeleccion, alinearSeleccion, desagruparSeleccion, distribuirSeleccion, duplicarSeleccion, ordenarSeleccion,
  pedirEditarTexto, seleccionarTodo,
} from "./acciones";
import { medidorCanvas } from "./medidor";
import type { ModoRecorte } from "./modo-recorte";
import { borrarSeleccion, pegar } from "./portapapeles";

export interface Entrada {
  id: string;
  titulo: string;
  atajo?: string;
  accion(): void;
}
export type Fila = Entrada | "---";

export function filasDelMenu(l: Lienzo, e: Elemento | null, mundo: Punto, modo: ModoRecorte): Fila[] {
  const f: Fila[] = [];
  const fila = (id: string, titulo: string, accion: () => void, atajo?: string) => f.push({ id, titulo, accion, atajo });
  if (e) {
    const liga = typeof e.link === "string" && e.link !== "" ? e.link : null;
    if (liga) {
      fila("abrir-destino", "Abrir destino", () => abrirDestino(l, e, liga));
      f.push("---");
    }
    if (e.relation !== undefined || e.evidence !== undefined || e.decision !== undefined) {
      fila("ver-evidencia", "Ver evidencia y decisión", () => { window.dispatchEvent(new CustomEvent("sfmap:ver-evidencia", { detail: { id: el.id(e) } })); });
      f.push("---");
    }
    fila("editar-texto", "Editar texto", () => pedirEditarTexto(l));
    fila("duplicar", "Duplicar", () => duplicarSeleccion(l), "Ctrl+D");
    if (el.tipo(e) === "image") {
      f.push("---");
      fila("recortar", "Recortar imagen", () => { modo.iniciar(); }, "Ctrl+K");
      if (modo.puedeQuitar()) fila("quitar-recorte", "Quitar recorte", () => modo.quitar());
    }
    f.push("---");
    fila("al-frente", "Traer al frente", () => ordenarSeleccion(l, "alFrente"));
    fila("al-fondo", "Enviar al fondo", () => ordenarSeleccion(l, "alFondo"));
    f.push("---");
    fila("agrupar", "Agrupar", () => agruparSeleccion(l), "Ctrl+G");
    fila("desagrupar", "Desagrupar", () => desagruparSeleccion(l));
    f.push("---");
    for (const [id, titulo, eje] of [
      ["alinear-izquierda", "Alinear a la izquierda", "izquierda"], ["centrar-h", "Centrar horizontal", "centro-h"],
      ["alinear-derecha", "Alinear a la derecha", "derecha"], ["alinear-arriba", "Alinear arriba", "arriba"],
      ["centrar-v", "Centrar vertical", "centro-v"], ["alinear-abajo", "Alinear abajo", "abajo"],
    ] as const) fila(id, titulo, () => alinearSeleccion(l, eje));
    fila("distribuir-h", "Distribuir en horizontal", () => distribuirSeleccion(l, true));
    fila("distribuir-v", "Distribuir en vertical", () => distribuirSeleccion(l, false));
    if (seOfrece(l.elementos.filter((x) => l.seleccion.tiene(el.id(x))))) fila("acomodar", "Acomodar", () => { acomodarSeleccion(l); });
    f.push("---");
    fila("eliminar", "Eliminar", () => borrarSeleccion(l));
  } else {
    for (const [id, titulo] of [["nota", "Nota"], ["tabla", "Tabla"], ["codigo", "Código"], ["embed", "Embed"]] as const) {
      fila(`poner-${id}`, `Poner ${titulo} aquí`, () => ponerAqui(l, id, mundo));
    }
    f.push("---");
    fila("pegar", "Pegar", () => { void pegar(l, mundo); }, "Ctrl+V");
    fila("seleccionar-todo", "Seleccionar todo", () => seleccionarTodo(l), "Ctrl+A");
    f.push("---");
    fila("encuadrar-todo", "Encuadrar todo", () => { l.seleccion.limpiar(); l.encuadrar(); });
  }
  return f;
}

export function ponerAqui(l: Lienzo, que: "nota" | "tabla" | "codigo" | "embed", w: Punto): Elemento {
  const z = l.zSiguiente;
  const nuevo =
    que === "nota" ? crear.nota(w, z)
    : que === "tabla" ? crear.tabla(w, [["Columna", "Columna"], ["", ""], ["", ""]], z, medidorCanvas)
    : que === "codigo" ? crear.codigo(w, "// código", z)
    : crear.embed(w, "https://", z);
  l.editar("crear", (els) => [...els, nuevo]);
  l.seleccion.poner([el.id(nuevo)]);
  l.ponerHerramienta("seleccionar");
  if (el.tipo(nuevo) === "shape") pedirEditarTexto(l);
  return nuevo;
}

function abrirDestino(l: Lienzo, e: Elemento, liga: string): void {
  window.dispatchEvent(new CustomEvent("sfmap:abrir-destino", { detail: { id: el.id(e), link: liga } }));
  if (/^https?:\/\//i.test(liga)) window.open(liga, "_blank", "noopener");
  l.redibujar();
}


export interface MenuContextual {
  readonly abierto: boolean;
  cerrar(): void;
}

export function activarMenu(l: Lienzo, modo: ModoRecorte): { menu: MenuContextual; quitar: () => void } {
  let raiz: HTMLElement | null = null;
  let quitarOyentes: (() => void) | null = null;

  const cerrar = () => {
    quitarOyentes?.();
    quitarOyentes = null;
    raiz?.remove();
    raiz = null;
  };

  function abrir(filas: Fila[], pantalla: Punto): void {
    cerrar();
    const t = temaDe(l.tema);
    const b = t.cromo.bisel;
    const m = document.createElement("div");
    m.className = "sfmap-menu-contextual";
    m.setAttribute("role", "menu");
    m.dataset.testid = "menu-contextual";
    Object.assign(m.style, {
      position: "absolute", zIndex: "50", minWidth: "220px", padding: "4px", boxSizing: "border-box",
      background: b.mid, color: t.tituloTexto, border: `1px solid ${b.borde}`, borderRadius: "8px",
      boxShadow: "0 8px 28px rgba(0,0,0,0.28)", font: '500 13px "Montserrat", sans-serif', userSelect: "none",
      maxHeight: "calc(100% - 16px)", overflowY: "auto",
    });
    for (const fila of filas) {
      if (fila === "---") {
        const s = document.createElement("div");
        s.setAttribute("role", "separator");
        Object.assign(s.style, { height: "1px", margin: "4px 6px", background: b.borde });
        m.appendChild(s);
        continue;
      }
      const it = document.createElement("button");
      it.type = "button";
      it.setAttribute("role", "menuitem");
      it.dataset.testid = `menu-${fila.id}`;
      Object.assign(it.style, {
        display: "flex", justifyContent: "space-between", gap: "24px", width: "100%", padding: "6px 10px",
        border: "0", borderRadius: "5px", background: "transparent", color: "inherit", font: "inherit",
        textAlign: "left", cursor: "default", outline: "none",
      });
      const nombre = document.createElement("span");
      nombre.textContent = fila.titulo;
      it.appendChild(nombre);
      if (fila.atajo) {
        const a = document.createElement("span");
        a.textContent = teclasPara(fila.atajo);
        a.style.opacity = "0.55";
        it.appendChild(a);
      }
      const resaltar = (si: boolean) => { it.style.background = si ? t.cromo.acentoSuave : "transparent"; };
      it.addEventListener("pointerenter", () => resaltar(true));
      it.addEventListener("pointerleave", () => resaltar(false));
      it.addEventListener("focus", () => resaltar(true));
      it.addEventListener("blur", () => resaltar(false));
      it.addEventListener("click", () => { cerrar(); fila.accion(); l.canvas.focus({ preventScroll: true }); });
      m.appendChild(it);
    }
    m.addEventListener("keydown", (ke) => {
      if (ke.key !== "ArrowDown" && ke.key !== "ArrowUp") return;
      const items = [...m.querySelectorAll<HTMLElement>('[role="menuitem"]')];
      const i = items.indexOf(document.activeElement as HTMLElement);
      const sig = ke.key === "ArrowDown" ? (i + 1) % items.length : (i <= 0 ? items.length - 1 : i - 1);
      items[sig]?.focus();
      ke.preventDefault();
      ke.stopPropagation();
    });
    l.contenedor.appendChild(m);
    const W = l.contenedor.clientWidth, H = l.contenedor.clientHeight;
    const x = Math.max(4, Math.min(pantalla.x, W - m.offsetWidth - 4));
    const y = Math.max(4, Math.min(pantalla.y, H - m.offsetHeight - 4));
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    raiz = m;

    const fuera = (pe: Event) => { if (raiz && !raiz.contains(pe.target as Node)) cerrar(); };
    const alCerrar = () => cerrar();
    window.addEventListener("pointerdown", fuera, true);
    window.addEventListener("wheel", alCerrar, true);
    window.addEventListener("blur", alCerrar);
    const noCamara = l.on("camara", alCerrar);
    quitarOyentes = () => {
      window.removeEventListener("pointerdown", fuera, true);
      window.removeEventListener("wheel", alCerrar, true);
      window.removeEventListener("blur", alCerrar);
      noCamara();
    };
  }

  const quitarGesto = registrarGesto({
    id: "edicion:menu", prioridad: 9500,
    pulsar(ev) {
      if (ev.boton !== 2) return undefined;
      const e = l.elementoEn(ev.mundo);
      if (e && !l.seleccion.tiene(el.id(e))) l.seleccion.poner(expandirSeleccion(l.elementos, [el.id(e)]));
      abrir(filasDelMenu(l, e, ev.mundo, modo), ev.pantalla);
      return null;
    },
  });

  return { menu: { get abierto() { return raiz !== null; }, cerrar }, quitar: () => { cerrar(); quitarGesto(); } };
}
