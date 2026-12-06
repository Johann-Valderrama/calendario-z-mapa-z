import { invoke } from "@tauri-apps/api/core";
import { crearApp, fijarReloj, interpretarAhora } from "../app";
import { activarCromo } from "../cromo";
import { crearDateKit, zonaDelSistema } from "../fechas";
import { activarHitos } from "../hitos";
import { activarLateral } from "../lateral";
import { activarTema } from "../tema";
import { activarTodoist, todoistDe } from "../todoist";
import { activarVistaVacia } from "../vista-vacia";
import { activarKanban } from "./index";

async function arrancar(raiz: HTMLElement): Promise<void> {
  const [carpeta, ahoraFija] = await Promise.all([
    invoke<string>("carpeta_datos").catch(() => null),
    invoke<string | null>("ahora_fija").catch(() => null),
  ]);
  if (ahoraFija) fijarReloj(interpretarAhora(ahoraFija));
  const app = await crearApp({ fechas: crearDateKit(zonaDelSistema()) });
  activarTema(app);
  activarLateral(app);
  activarHitos(app);
  activarVistaVacia(app);
  activarTodoist(app);
  activarKanban(app);
  activarCromo(app);
  app.estado.setMode("kanban");
  (window as unknown as { __kb: unknown }).__kb = { app, estado: todoistDe(app) };
  app.montar(raiz);
  if (carpeta) raiz.setAttribute("data-carpeta", carpeta);
}

const raiz = document.getElementById("app");
if (raiz) arrancar(raiz).catch((e) => { raiz.dataset.error = String(e instanceof Error ? e.stack : e); console.error(e); });
