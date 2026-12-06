import { esCampoDeTexto, type App } from "../app";

export const VENTANA_DOBLE_MS = 150;

export interface OpcionesPuente {
  reloj?: () => number;
  enCampo?: () => boolean;
}

export interface Puente {
  alMenu(id: string): boolean;
  alTecla(conMeta: boolean): boolean;
}

export function crearPuente(app: App, o: OpcionesPuente = {}): Puente {
  const reloj = o.reloj ?? (() => performance.now());
  const enCampo = o.enCampo ?? (() => esCampoDeTexto(document.activeElement));
  let ultimaTecla = -Infinity;
  let ultimoMenu = -Infinity;
  return {
    alMenu(id) {
      const t = reloj();
      if (t - ultimaTecla < VENTANA_DOBLE_MS) return false;
      ultimoMenu = t;
      return app.atajos.ejecutar(id, enCampo());
    },
    alTecla(conMeta) {
      if (!conMeta) return false;
      const t = reloj();
      if (t - ultimoMenu < VENTANA_DOBLE_MS) return true;
      ultimaTecla = t;
      return false;
    },
  };
}
