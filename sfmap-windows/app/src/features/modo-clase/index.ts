import { registrarAtajo, registrarFiltroPintado, registrarFondo, type Atajo, type Lienzo } from "../lienzo";
import { pintarFondo } from "../tema";
import { esAtajoDeMenu } from "./atajos-menu";
import { ajusteEscena, Estado, tope } from "./escena";

export * from "./escena";
export { esAtajoDeMenu };

export const PRIORIDAD_MODO_CLASE = 1000;

export function atajoModoClase(st: Estado): Atajo {
  return {
    id: "modo-clase:teclas",
    combo: "*",
    prioridad: PRIORIDAD_MODO_CLASE,
    accion(ev, l) {
      if (ev.codigo === "F5") {
        if (st.activo) st.salir(); else st.entrar(tope(l.elementos));
        return true;
      }
      if (!st.activo || esAtajoDeMenu(ev)) return false;
      switch (ev.codigo) {
        case "ArrowRight": case "Space": st.avanzar(); break;
        case "ArrowLeft": st.retroceder(); break;
        case "Escape": st.salir(); break;
        default: if (ev.tecla.toLowerCase() === "r") st.revelarTodo();
      }
      return true;
    },
  };
}

const estados = new WeakMap<Lienzo, Estado>();
export const modoClaseDe = (l: Lienzo): Estado | undefined => estados.get(l);

export function activarModoClase(lienzo: Lienzo, st: Estado = new Estado()): () => void {
  estados.set(lienzo, st);
  let quitarFondo: (() => void) | null = null;
  st.alRepintar = () => {
    if (st.activo && !quitarFondo) quitarFondo = registrarFondo((ctx, info) => pintarFondo(ctx, info, "liso"));
    else if (!st.activo && quitarFondo) { quitarFondo(); quitarFondo = null; }
    lienzo.redibujar();
  };
  const quitar = [
    registrarAtajo(atajoModoClase(st)),
    lienzo.on("pagina", (recarga) => { if (st.activo && !recarga) st.entrar(tope(lienzo.elementos)); }),
    registrarFiltroPintado((e, info) => (info.exportando ? null : ajusteEscena(e, st, info.capa))),
  ];
  return () => {
    if (st.activo) st.salir();
    for (const q of quitar) q();
    st.alRepintar = null;
    estados.delete(lienzo);
  };
}
