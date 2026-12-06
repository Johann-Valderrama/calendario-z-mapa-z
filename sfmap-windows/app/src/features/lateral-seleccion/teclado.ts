import { registrarAtajo, type Lienzo } from "../lienzo";
import { raizDe, type Lateral } from "../lateral";
import { aPlegar, carpetaVecina, lienzoEnPosicion, lienzoVecino, lienzosEn } from "./modelo";


const FLECHAS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
const DIGITOS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function instalarTeclado(lat: Lateral): () => void {
  const carpetaCursor = (): string | null => {
    if (lat.foco) return lat.foco;
    const deActual = lat.paginas.find((p) => p.id === lat.sesion.id)?.carpeta ?? null;
    if (deActual && raizDe(lat.carpetas, deActual) === lat.espacio) return deActual;
    return lat.espacio;
  };
  const lienzosDelCursor = () => lienzosEn(lat.paginas, carpetaCursor(), lat.orden);
  const mostrarPanel = () => { if (!lat.abierto) lat.alternar(); };

  const carpeta = (paso: number) => {
    const id = carpetaVecina(lat.carpetasVisibles, lat.espacio, carpetaCursor(), paso, lat.orden);
    if (!id) return;
    mostrarPanel();
    for (const vieja of aPlegar(lat.carpetas, carpetaCursor(), id)) lat.plegar(vieja);
    lat.ponerFoco(id);
    lat.abrirCarpeta(id);
  };
  const lienzoSiguiente = (paso: number) => {
    const id = lienzoVecino(lienzosDelCursor(), lat.sesion.id, paso);
    if (id && id !== lat.sesion.id) void lat.abrirPagina(id);
  };
  const saltar = (n: number) => {
    const id = lienzoEnPosicion(lienzosDelCursor(), n);
    if (id && id !== lat.sesion.id) void lat.abrirPagina(id);
  };

  const sinSeleccion = (l: Lienzo) => l.seleccion.vacia;
  const quitar = [
    registrarAtajo({
      id: "lateral-seleccion:flechas", combo: FLECHAS.flatMap((k) => [k, `Shift+${k}`]), prioridad: 400, cuando: sinSeleccion,
      accion(ev) {
        switch (ev.tecla) {
          case "ArrowLeft": carpeta(-1); break;
          case "ArrowRight": carpeta(1); break;
          case "ArrowUp": lienzoSiguiente(-1); break;
          case "ArrowDown": lienzoSiguiente(1); break;
          default: return false;
        }
      },
    }),
    registrarAtajo({
      id: "lateral-seleccion:intro", combo: "Enter", prioridad: 400, repetir: false, cuando: sinSeleccion,
      accion(ev) {
        if (ev.codigo === "NumpadEnter") return false;
        const c = carpetaCursor();
        if (!c) return false;
        mostrarPanel();
        lat.alternarExpansion(c);
      },
    }),
    registrarAtajo({
      id: "lateral-seleccion:digitos", combo: DIGITOS, prioridad: 200, repetir: false,
      accion: (ev) => { const n = Number(ev.tecla); if (!Number.isInteger(n)) return false; saltar(n); },
    }),
  ];
  return () => { for (const q of quitar) q(); };
}
