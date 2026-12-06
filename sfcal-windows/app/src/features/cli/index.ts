import type { OpcionesRejilla } from "../rejilla";
import { HORAS_SNAPSHOT, type ModoCli } from "./logica";

export { ejecutarModoCli } from "./ejecutar";
export type { ModoCli } from "./logica";
export { leerModoCli } from "./puente";

export function opcionesRejillaCli(cli: ModoCli): OpcionesRejilla {
  return cli.modo === "snapshot" ? { horas: { ...HORAS_SNAPSHOT } } : {};
}
