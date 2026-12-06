import type { Lienzo } from "../lienzo";
import { ajustesTinta, grosorTintaAjustado, ponerTinta, railDe } from "../herramientas";
import { ajustesGoma, grosorAjustado, mostrarAviso, ponerGoma } from "../goma";
import { DE_TINTA, NOMBRE_AVISO } from "./reglas";

export function ajustarGrosor(l: Lienzo, pasos: number): void {
  if (!DE_TINTA.has(l.herramienta)) l.ponerHerramienta("pen");
  const h = l.herramienta;
  if (h === "eraser") {
    const nuevo = grosorAjustado(ajustesGoma().grosor, pasos);
    if (nuevo === ajustesGoma().grosor) return;
    ponerGoma({ grosor: nuevo });
    mostrarAviso(l, `${NOMBRE_AVISO[h]} · ${Math.trunc(nuevo)}`, nuevo);
  } else {
    const nuevo = grosorTintaAjustado(ajustesTinta().grosor, pasos);
    if (nuevo === ajustesTinta().grosor) return;
    ponerTinta({ grosor: nuevo });
    mostrarAviso(l, `${NOMBRE_AVISO[h]} · ${Math.trunc(nuevo)}`, nuevo);
  }
  railDe(l)?.abrirGrupoDe(h);
}
