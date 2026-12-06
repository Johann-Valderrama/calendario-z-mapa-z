import { correrUtileria, utileriaPedida } from "../hojas-dev";
import type { Lienzo, SesionPagina } from "../lienzo";
import { activarRelanzar } from "../relanzar";
import { activarSonda } from "../sonda";
import { aplicarTemaArgumento, leerArgumentos, pedirPaginaArgumento } from "./argumentos";
import { activarCamaraRecordada } from "./camara";
import { correrCli, SinVentana } from "./cli";
import { instalarBarraMac } from "./barra-mac";
import { lanzarCombo, MenuApp } from "./menu";

export { leerArgumentos, type Argumentos, type Cli } from "./argumentos";
export { leerCamara, escribirCamara, ESPERA_CAMARA_MS, type CamaraRecordada } from "./camara";
export { ejecutarCli } from "./cli";
export { GRUPOS, type EntradaMenu, type GrupoMenu } from "./entradas-publicas";
export { MenuApp, lanzarCombo } from "./menu";

export function activarMenus(lienzo: Lienzo, sesion: SesionPagina): () => void {
  const args = leerArgumentos();
  if (args.cli) {
    void correrCli(args.cli);
    throw new SinVentana();
  }
  const utileria = utileriaPedida();
  if (utileria) {
    void correrUtileria(utileria, { lienzo, sesion });
    throw new SinVentana();
  }
  if (args.pagina) pedirPaginaArgumento(lienzo, args.pagina);
  if (args.tema) aplicarTemaArgumento(lienzo, args.tema);
  const camara = activarCamaraRecordada(lienzo, sesion);
  const menu = new MenuApp(lienzo);
  const barraMac = instalarBarraMac((e) => void menu.ejecutar(e), lanzarCombo);
  Object.assign(window, { __sfmapMenu: menu });
  const relanzar = activarRelanzar(lienzo);
  const sonda = activarSonda();
  return () => { camara(); barraMac(); menu.destruir(); relanzar(); void sonda.then((q) => q()); };
}
