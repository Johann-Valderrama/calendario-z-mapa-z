import type { App } from "../app";
import { registrarAtajos } from "./atajos";
import "./cromo.css";
import { montarEncabezado } from "./encabezado";
export { ranuraEncabezado } from "./encabezado";
import { instalarRueda, type OpcionesRueda } from "./rueda";
import { montarSuperposiciones } from "./superposiciones";
import { ventanaTauri, type Ventana } from "./ventana";

export { tarjetaBorrador, tarjetaDetalle } from "./superposiciones";
export { partesDelTitulo, tituloDelModo } from "./titulo";
export type { Ventana } from "./ventana";

export interface OpcionesCromo {
  ventana?: Ventana;
  rueda?: OpcionesRueda;
}

export function activarCromo(app: App, o: OpcionesCromo = {}): () => void {
  const ventana = o.ventana ?? ventanaTauri;
  const quitarAtajos = registrarAtajos(app, ventana);
  const quitarMontaje = app.alMontar((a) => {
    const quitar = [
      montarEncabezado(a.region("encabezado"), a, ventana),
      montarSuperposiciones(a.region("superposiciones"), a),
      instalarRueda(a, window, o.rueda),
    ];
    return () => quitar.forEach((f) => f());
  });
  return () => {
    quitarAtajos();
    quitarMontaje();
  };
}
