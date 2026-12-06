import { invoke } from "@tauri-apps/api/core";
import { crearApp, fijarReloj, interpretarAhora } from "../app";
import { activarBorrar } from "../borrar";
import { activarCromo } from "../cromo";
import { activarEditor } from "../editor";
import { crearDateKit, zonaDelSistema } from "../fechas";
import { activarHitos } from "../hitos";
import { activarLateral } from "../lateral";
import { activarPanelTareas } from "../panel-tareas";
import { activarRejilla } from "../rejilla";
import { activarTema } from "../tema";
import { activarTodoist, todoistDe } from "../todoist";
import { activarVistaAgenda } from "../vista-agenda";
import { activarVistaAnio } from "../vista-anio";
import { activarVistaMes } from "../vista-mes";
import { activarVistaVacia } from "../vista-vacia";
import { activarTareasVistas, tareasConFecha } from "./index";

async function arrancar(raiz: HTMLElement): Promise<void> {
  const [carpeta, ahoraFija] = await Promise.all([
    invoke<string>("carpeta_datos").catch(() => null),
    invoke<string | null>("ahora_fija").catch(() => null),
  ]);
  if (ahoraFija) fijarReloj(interpretarAhora(ahoraFija));
  const app = await crearApp({ fechas: crearDateKit(zonaDelSistema()) });
  activarTema(app);
  activarTodoist(app);
  activarTareasVistas(app);
  activarLateral(app);
  activarHitos(app);
  activarVistaVacia(app);
  activarVistaAnio(app);
  activarVistaMes(app);
  activarVistaAgenda(app);
  let quitarRejilla = activarRejilla(app);
  activarPanelTareas(app);
  activarCromo(app);
  activarEditor(app);
  activarBorrar(app);
  (window as unknown as { __e3e: unknown }).__e3e = {
    app,
    td: todoistDe(app),
    tareasConFecha: (dia: Date) => tareasConFecha(app, dia),
    encuadre(lo: number | null, hi?: number) {
      const anterior = quitarRejilla;
      quitarRejilla = activarRejilla(app, lo === null ? {} : { horas: { lo, hi: hi ?? 24 } });
      anterior();
    },
  };
  app.montar(raiz);
  if (carpeta) raiz.setAttribute("data-carpeta", carpeta);
}

const raiz = document.getElementById("app");
if (raiz) arrancar(raiz).catch((e) => { raiz.dataset.error = String(e instanceof Error ? e.stack : e); console.error(e); });
