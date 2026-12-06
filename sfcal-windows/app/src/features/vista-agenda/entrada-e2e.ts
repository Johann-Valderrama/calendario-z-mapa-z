import { invoke } from "@tauri-apps/api/core";
import { crearApp, fijarReloj, interpretarAhora } from "../app";
import { crearDateKit, zonaDelSistema } from "../fechas";
import { activarTema } from "../tema";
import { activarVistaVacia } from "../vista-vacia";
import { activarVistaAgenda } from "./index";

async function arrancar(raiz: HTMLElement): Promise<void> {
  const [carpeta, ahoraFija] = await Promise.all([
    invoke<string>("carpeta_datos").catch(() => null),
    invoke<string | null>("ahora_fija").catch(() => null),
  ]);
  if (ahoraFija) fijarReloj(interpretarAhora(ahoraFija));
  const app = await crearApp({ fechas: crearDateKit(zonaDelSistema()) });
  activarTema(app);
  activarVistaVacia(app);
  activarVistaAgenda(app);
  const abiertos: { id: string; ancla: string | undefined }[] = [];
  app.ranuras.alInteractuar("abrir-evento", (d) => { abiertos.push({ id: d.evento.id, ancla: d.ancla.dataset.testid }); return true; });
  app.estado.setMode("agenda");
  (window as unknown as { __ag: unknown }).__ag = { app, abiertos };
  app.montar(raiz);
  if (carpeta) raiz.setAttribute("data-carpeta", carpeta);
}

const raiz = document.getElementById("app");
if (raiz) void arrancar(raiz);
