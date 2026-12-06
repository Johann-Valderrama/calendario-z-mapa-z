import type { App } from "../app";
import "./hitos.css";
import { montarBanda } from "./banda";

export { diaDeReferencia, hitosDeLaBanda, tinteDe } from "./hitos";

export function activarHitos(app: App): () => void {
  return app.alMontar((a) => montarBanda(a.region("banda"), a));
}
