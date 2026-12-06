import type { App } from "../app";
import { montarControlador } from "./controlador";
import "./editor.css";

export function activarEditor(app: App): () => void {
  return app.alMontar((a) => montarControlador(a));
}
