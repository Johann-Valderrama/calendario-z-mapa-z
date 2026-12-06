import type { App } from "../app";
import { montarLateral } from "./lateral";

export { crearLogoMark } from "./iconos";
export { ayudaSync, etiquetaSync } from "./insignia";

export function activarLateral(app: App): () => void {
  return app.alMontar((a) => montarLateral(a.region("lateral"), a));
}
