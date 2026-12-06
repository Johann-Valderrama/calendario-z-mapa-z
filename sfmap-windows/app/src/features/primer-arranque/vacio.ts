import { aplicarVariables, instalarCromo } from "../barra-contextual";
import { ALTO_BANDA, lateralDe } from "../lateral";
import type { Lienzo } from "../lienzo";
import { NOMBRE_APP } from "../marca";
import { portatilDe } from "../portatil";
import { temaDe } from "../tema";

const CSS = `
.sfv-capa{position:absolute;left:var(--sf-lateral-ancho,0px);right:0;top:${ALTO_BANDA}px;bottom:0;z-index:35;display:flex;align-items:center;justify-content:center;
  pointer-events:auto;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfv-capa,.sfv-capa *{box-sizing:border-box}
.sfv-capa[hidden]{display:none!important}
.sfv-tarjeta{width:min(440px,calc(100% - 48px));padding:28px 30px 26px;border-radius:14px;text-align:center;
  background:var(--sf-barra-fondo);border:1px solid var(--sf-barra-borde);box-shadow:0 8px 28px rgba(0,0,0,.14)}
.sfv-titulo{margin:0;font:700 18px/24px var(--sf-fuente)}
.sfv-texto{margin:8px 0 20px;font:500 13px/19px var(--sf-fuente);color:var(--sf-pie)}
.sfv-botones{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.sfv-boton{appearance:none;margin:0;padding:0 16px;min-height:var(--objetivo-min,34px);border-radius:8px;cursor:pointer;
  border:1px solid var(--sf-barra-borde);background:transparent;color:var(--sf-texto);font:600 13px/18px var(--sf-fuente)}
.sfv-boton:hover,.sfv-boton:focus-visible{outline:none;border-color:var(--sf-acento)}
.sfv-boton--primario{background:var(--sf-acento);border-color:var(--sf-acento);color:#fff}
`;

function instalarCss(): void {
  if (document.getElementById("sfv-css")) return;
  const s = document.createElement("style");
  s.id = "sfv-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

function nodo<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

export function activarVacio(lienzo: Lienzo): () => void {
  instalarCromo();
  instalarCss();
  const abrir = nodo("button", { type: "button", class: "sfv-boton sfv-boton--primario", "data-testid": "arranque-abrir" }, "Abrir .sfmap…");
  const capa = nodo("section", { class: "sfv-capa", "aria-label": "Biblioteca vacía", "data-testid": "arranque-vacio" },
    nodo("div", { class: "sfv-tarjeta" },
      nodo("h2", { class: "sfv-titulo" }, "Tu biblioteca está vacía"),
      nodo("p", { class: "sfv-texto" }, `Abre un archivo .sfmap para empezar en ${NOMBRE_APP}.`),
      nodo("div", { class: "sfv-botones" }, abrir)));
  capa.hidden = true;
  lienzo.contenedor.append(capa);

  let temaVisto: unknown = null;
  const pintarTema = () => { temaVisto = lienzo.tema; aplicarVariables(capa, temaDe(lienzo.tema)); };
  pintarTema();
  const quitarTema = lienzo.on("cuadro", () => { if (lienzo.tema !== temaVisto) pintarTema(); });

  abrir.addEventListener("click", () => { void portatilDe(lienzo)?.importar(); });

  const lateral = lateralDe(lienzo);
  const actualizar = () => { capa.hidden = !(lateral?.cargado && lateral.paginas.length === 0); };
  const quitarLateral = lateral?.alCambiar(actualizar);
  actualizar();

  return () => { quitarTema(); quitarLateral?.(); capa.remove(); };
}
