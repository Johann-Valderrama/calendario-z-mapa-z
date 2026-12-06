import type { App } from "../app";
import { ranuraEncabezado } from "../cromo";
import { montarHoja, type Hoja } from "./hoja";
import "./hoja-atajos.css";

export { GRUPOS, idsListados } from "./lista";

export function activarHojaAtajos(app: App): () => void {
  let hoja: Hoja | null = null;
  const quitarAtajo = app.atajos.registrar({
    id: "hoja-atajos:alternar",
    combo: "Ctrl+/",
    accion: () => {
      if (!hoja) return false;
      hoja.alternar();
    },
  });
  const quitarMontaje = app.alMontar((a) => {
    hoja = montarHoja(a.region("superposiciones"), ranuraEncabezado(a));
    return () => {
      hoja?.quitar();
      hoja = null;
    };
  });
  return () => {
    quitarAtajo();
    quitarMontaje();
  };
}
