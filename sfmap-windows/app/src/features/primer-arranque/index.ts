import type { Lienzo, SesionPagina } from "../lienzo";
import { listar } from "../biblioteca";
import { lateralDe, leerUltima } from "../lateral";
import { elegirDestino } from "./destino";
import { activarVacio } from "./vacio";

let pedida: string | null = null;
export function pedirApertura(id: string | null): void {
  pedida = id;
}

export async function activarPrimerArranque(lienzo: Lienzo, sesion: SesionPagina): Promise<void> {
  activarVacio(lienzo);
  const lateral = lateralDe(lienzo);
  try {
    const lista = await listar();
    const d = elegirDestino({ ids: lista.paginas.map((p) => p.id), pedida, recordada: leerUltima() });
    if (lateral) {
      lateral.seguirEspacio = d.seguirEspacio;
      if (!d.seguirEspacio) {
        lateral.ponerEspacio(null);
        lateral.ponerAbierto(true);
      }
      await lateral.refrescar(true);
    }
    if (d.id) await sesion.abrir(d.id);
  } catch (e) {
    console.warn("[sfmap] no se abrio ningun lienzo del almacen:", e);
  }
  if (lateral) lateral.seguirEspacio = true;
}
