import { infoModo, type App, type ModoVista } from "../app";
import { registrarAtajosCrear } from "./crear";
import "./rejilla.css";
import { montarRejilla, type OpcionesRejilla } from "./vista";

export type { OpcionesRejilla } from "./vista";
export type { Horas } from "./geometria";

const ALIAS: Partial<Record<ModoVista, readonly string[]>> = { day: ["D"], week: ["W"] };

export function activarRejilla(app: App, opciones: OpcionesRejilla = {}): () => void {
  const quitar = (["day", "fourDay", "week"] as const).map((id) =>
    app.vistas.registrar({
      ...infoModo(id),
      alias: ALIAS[id],
      montar: (contenedor, a) => montarRejilla(contenedor, a, opciones),
    }),
  );
  quitar.push(registrarAtajosCrear(app));
  return () => quitar.forEach((q) => q());
}
