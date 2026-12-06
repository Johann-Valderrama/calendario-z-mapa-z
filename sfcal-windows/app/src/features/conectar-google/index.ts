import type { App } from "../app";
import { montarAsistente } from "./asistente";
import { ControladorConectar } from "./controlador";
import { etiquetaConErrorDeAuth } from "./logica";
import { puenteTauri, type PuenteConectar } from "./puente";
import "./conectar-google.css";

export type { EstadoAsistente, Paso } from "./controlador";
export type { CuentaConectada, PuenteConectar } from "./puente";

const controladores = new WeakMap<App, ControladorConectar>();

export function activarConectarGoogle(app: App, opciones: { puente?: PuenteConectar } = {}): void {
  const c = new ControladorConectar(opciones.puente ?? puenteTauri, {
    cuentas: () => app.tienda.accounts,
    recargarCuentas: () => app.tienda.cargar(),
  });
  controladores.set(app, c);
  app.alMontar((app) => {
    const quitarAsistente = montarAsistente(app.region("superposiciones"), c);
    const avisadas = new Set<string>();
    const revisarAuth = () => {
      const et = etiquetaConErrorDeAuth(app.tienda.health, app.tienda.accounts);
      if (et && !avisadas.has(et) && !c.estado.abierto) {
        avisadas.add(et);
        c.abrir({ etiqueta: et });
      }
    };
    const quitarTienda = app.tienda.suscribir((campos) => campos.has("health") && revisarAuth());
    revisarAuth();
    return () => {
      quitarTienda();
      c.cerrar();
      quitarAsistente();
    };
  });
}

export function abrirConectarGoogle(app: App, opciones: { etiqueta?: string } = {}): void {
  const c = controladores.get(app);
  if (!c) throw new Error("El asistente de Google no está activado. Qué hacer: llama activarConectarGoogle(app) antes de app.montar.");
  c.abrir(opciones);
}
