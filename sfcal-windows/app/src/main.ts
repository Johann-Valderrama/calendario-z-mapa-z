import { invoke } from "@tauri-apps/api/core";
import { crearApp, fijarReloj, interpretarAhora } from "./features/app";
import { crearDateKit, zonaDelSistema } from "./features/fechas";
import { activarTema } from "./features/tema";
import { activarTodoist } from "./features/todoist";
import { activarSyncGoogle } from "./features/sync-google";
import { activarEscrituraGoogle } from "./features/escritura-google";
import { activarEspejo } from "./features/espejo";
import { activarTareasVistas } from "./features/tareas-vistas";
import { activarVistaVacia } from "./features/vista-vacia";
import { activarVistaAnio } from "./features/vista-anio";
import { activarVistaMes } from "./features/vista-mes";
import { activarVistaAgenda } from "./features/vista-agenda";
import { activarRejilla } from "./features/rejilla";
import { activarPanelTareas } from "./features/panel-tareas";
import { activarKanban } from "./features/kanban";
import { activarLateral } from "./features/lateral";
import { activarHitos } from "./features/hitos";
import { activarCromo } from "./features/cromo";
import { activarHojaAtajos } from "./features/hoja-atajos";
import { activarAjustesInicio } from "./features/ajustes-inicio";
import { activarMenuMac } from "./features/menu-mac";
import { activarConectarGoogle } from "./features/conectar-google";
import { activarTareaDetalle } from "./features/tarea-detalle";
import { activarEditor } from "./features/editor";
import { activarBorrar } from "./features/borrar";
import { ejecutarModoCli, leerModoCli, opcionesRejillaCli } from "./features/cli";
import { activarApiLocal } from "./features/api-local";
import { activarPeticionVista } from "./features/peticion-vista";
import { activarTaller, leerModoTaller } from "./features/taller";

async function arrancar(raiz: HTMLElement): Promise<void> {
  const [carpeta, ahoraFija, cli, taller] = await Promise.all([
    invoke<string>("carpeta_datos").catch(() => null),
    invoke<string | null>("ahora_fija").catch(() => null),
    leerModoCli(),
    leerModoTaller(),
  ]);
  if (ahoraFija) {
    try {
      fijarReloj(interpretarAhora(ahoraFija));
    } catch (e) {
      console.error(e);
      raiz.dataset.ahoraError = e instanceof Error ? e.message : String(e);
    }
  }
  const app = await crearApp({ fechas: crearDateKit(zonaDelSistema()) });

  activarTema(app);
  if (taller) {
    activarTaller(app);
  } else {
    activarTodoist(app);
    activarSyncGoogle(app);
    activarEscrituraGoogle(app);
    activarEspejo(app);
  }
  activarTareasVistas(app);
  activarLateral(app);
  activarHitos(app);

  activarVistaVacia(app);
  activarVistaAnio(app);
  activarVistaMes(app);
  activarVistaAgenda(app);
  activarRejilla(app, opcionesRejillaCli(cli));
  activarPanelTareas(app);
  activarKanban(app);
  activarCromo(app);
  activarHojaAtajos(app);
  activarAjustesInicio(app);
  activarMenuMac(app);
  activarConectarGoogle(app);
  activarTareaDetalle(app);
  activarEditor(app);
  activarBorrar(app);

  if (cli.modo !== "gui") return void ejecutarModoCli(app, cli, () => app.montar(raiz));
  app.montar(raiz);
  activarPeticionVista(app);
  void activarApiLocal(app);
  if (carpeta) raiz.setAttribute("data-carpeta", carpeta);
}

const raiz = document.getElementById("app");
if (raiz) void arrancar(raiz);
