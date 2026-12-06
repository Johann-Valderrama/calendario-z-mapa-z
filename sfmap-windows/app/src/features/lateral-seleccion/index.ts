import type { Lienzo, SesionPagina } from "../lienzo";
import { lateralDe, type Lateral } from "../lateral";
import { Arrastre } from "./arrastre";
import { Lote } from "./lote";
import { instalarTeclado } from "./teclado";


export const REFRESCO_MS = 4000;

const CSS = `
.sfl-fila.sfl-cursor{background:var(--sfl-activa)}
.sfl-capa.sfls-arrastre,.sfl-capa.sfls-arrastre *{cursor:grabbing!important}
`;

function instalarCss(): void {
  if (document.getElementById("sfls-css")) return;
  const s = document.createElement("style");
  s.id = "sfls-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

export function activarLateralSeleccion(lienzo: Lienzo, _sesion: SesionPagina): () => void {
  const lat: Lateral | undefined = lateralDe(lienzo);
  if (!lat) return () => {};
  instalarCss();
  const lote = new Lote(lat);
  const arrastre = new Arrastre(lat);

  const quitarExt = lat.extender({
    ...lote.extension(),
    decorarFila(el, info) {
      lote.marcar(el, info.tipo === "pagina" ? info.id : null);
      const cursor = (info.tipo === "carpeta" || info.tipo === "espacio") && !!info.id && info.id === lat.foco;
      el.classList.toggle("sfl-cursor", cursor);
      if (cursor) el.setAttribute("data-cursor", "1"); else el.removeAttribute("data-cursor");
      arrastre.decorar(el, info);
    },
    alReconstruir() { lote.podar(); },
    alCambiarEspacio() { lote.limpiar(); },
  });

  const lista = lat.vista.lista;
  const alBajar = (ev: PointerEvent) => {
    if (ev.defaultPrevented || ev.button !== 0 || (ev.target as HTMLElement).closest(".sfl-mas, .sfl-edicion")) return;
    if (lista.querySelector(".sfl-edicion")) return;
    ev.preventDefault();
    lienzo.canvas.focus({ preventScroll: true });
  };
  lista.addEventListener("pointerdown", alBajar);

  const quitarTeclado = instalarTeclado(lat);

  const reloj = window.setInterval(() => { if (!arrastre.activo) void lat.refrescar(); }, REFRESCO_MS);

  Object.assign(window, { __sfmapLateralSeleccion: { lote: () => lote.ids(), get arrastrando() { return arrastre.activo; } } });

  return () => {
    window.clearInterval(reloj);
    lista.removeEventListener("pointerdown", alBajar);
    quitarTeclado();
    arrastre.destruir();
    quitarExt();
  };
}
