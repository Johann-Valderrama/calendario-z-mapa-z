import { registrarAtajo, type Lienzo } from "../lienzo";
import { railDe } from "../herramientas";
import { ajustarGrosor } from "./grosor";
import { lapizEnRango, seguirLapiz } from "./lapiz";
import { pasoDeTecla, TECLAS_TABLETA } from "./reglas";
import { tintaViva } from "./vivo";

export { ajustarGrosor } from "./grosor";
export { lapizEnRango } from "./lapiz";
export { pasoDeTecla, TECLAS_TABLETA, DE_TINTA } from "./reglas";

export function activarTintaEntrada(lienzo: Lienzo): () => void {
  const quitar = [
    seguirLapiz(),
    tintaViva(lienzo),
    registrarAtajo({
      id: "tinta-entrada:grosor", combo: ["]", "[", ".", ","], prioridad: 150,
      accion(ev, l) {
        const paso = pasoDeTecla(ev.tecla);
        if (!paso) return false;
        ajustarGrosor(l, paso);
      },
    }),
    ...TECLAS_TABLETA.map((t) => registrarAtajo({
      id: `tinta-entrada:${t.herramienta}`, combo: t.combo, prioridad: t.prioridad, repetir: false,
      cuando: t.conLapiz ? lapizEnRango : undefined,
      accion(_ev, l) { l.ponerHerramienta(t.herramienta); railDe(l)?.abrirGrupoDe(t.herramienta); },
    })),
  ];
  return () => { for (const q of quitar) q(); };
}
