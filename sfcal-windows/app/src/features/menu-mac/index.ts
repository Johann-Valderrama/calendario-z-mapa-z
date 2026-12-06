import { listen } from "@tauri-apps/api/event";
import { esMac, type App } from "../app";
import { crearPuente, type OpcionesPuente } from "./menu";

export { crearPuente, VENTANA_DOBLE_MS } from "./menu";
export type { OpcionesPuente, Puente } from "./menu";

export interface OpcionesMenuMac extends OpcionesPuente {
  escuchar?: (alId: (id: string) => void) => Promise<() => void>;
}

export function activarMenuMac(app: App, o: OpcionesMenuMac = {}): () => void {
  if (!esMac()) return () => {};
  const puente = crearPuente(app, o);
  const escuchar = o.escuchar ?? ((alId) => listen<string>("menu", (e) => alId(e.payload)));
  const tecla = (e: KeyboardEvent) => {
    if (puente.alTecla(e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  window.addEventListener("keydown", tecla, true);
  const baja = escuchar((id) => void puente.alMenu(id));
  return () => {
    window.removeEventListener("keydown", tecla, true);
    void baja.then((f) => f());
  };
}
