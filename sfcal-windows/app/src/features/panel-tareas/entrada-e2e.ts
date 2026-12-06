import { invoke } from "@tauri-apps/api/core";
import { crearApp, fijarReloj, interpretarAhora } from "../app";
import { crearDateKit, zonaDelSistema } from "../fechas";
import { activarTema } from "../tema";
import { activarTodoist, todoistDe } from "../todoist";
import { activarVistaVacia } from "../vista-vacia";
import { activarPanelTareas } from "./index";

async function arrancar(raiz: HTMLElement): Promise<void> {
  const [carpeta, ahoraFija] = await Promise.all([
    invoke<string>("carpeta_datos").catch(() => null),
    invoke<string | null>("ahora_fija").catch(() => null),
  ]);
  if (ahoraFija) fijarReloj(interpretarAhora(ahoraFija));
  const app = await crearApp({ fechas: crearDateKit(zonaDelSistema()) });
  activarTema(app);
  activarVistaVacia(app);
  activarTodoist(app);
  activarPanelTareas(app);
  (window as unknown as { __tp: unknown }).__tp = { app, estado: todoistDe(app) };
  app.montar(raiz);
  if (carpeta) raiz.setAttribute("data-carpeta", carpeta);
}

const raiz = document.getElementById("app");
if (raiz) arrancar(raiz).catch((e) => { raiz.dataset.error = String(e instanceof Error ? e.stack : e); console.error(e); });
