import "./styles.css";
import { Lienzo, SesionPagina, registrarGesto, renderizarAImagen } from "./features/lienzo";
import { parse } from "./features/modelo";
import { activarPintorCajas, cajasUltimoCuadro } from "./features/pintor-cajas";
import { activarTema } from "./features/tema";
import { activarPintorFigura } from "./features/pintor-figura";
import { activarPintorTexto } from "./features/pintor-texto";
import { activarPintorConector } from "./features/pintor-conector";
import { activarPintorSeccion } from "./features/pintor-seccion";
import { activarPintorImagen } from "./features/pintor-imagen";
import { activarTinta } from "./features/tinta";
import { activarPintorTabla } from "./features/pintor-tabla";
import { activarPintorRoles } from "./features/pintor-roles";
import { activarSuperposiciones } from "./features/superposiciones";
import { activarRenderPagina } from "./features/render-pagina";
import { activarCamara } from "./features/lienzo/camara";
import { activarSeleccion } from "./features/seleccion";
import { activarLazo } from "./features/lazo";
import { activarRuteoConector } from "./features/ruteo-conector";
import { activarEditorTexto } from "./features/editor-texto";
import { activarEdicion } from "./features/edicion";
import { activarBarraContextual } from "./features/barra-contextual";
import { activarHerramientas } from "./features/herramientas";
import { activarGoma } from "./features/goma";
import { activarTintaEntrada } from "./features/tinta-entrada";
import { activarDialTableta } from "./features/dial-tableta";
import { activarLateral } from "./features/lateral";
import { activarHeader } from "./features/header";
import { activarLateralSeleccion } from "./features/lateral-seleccion";
import { activarGuardado } from "./features/guardado";
import { activarPortatil } from "./features/portatil";
import { activarAjustes } from "./features/ajustes";
import { activarEstado, estadoDe } from "./features/estado";
import { activarCompilador } from "./features/compilador";
import { activarMinimapa } from "./features/minimapa";
import { activarMenus } from "./features/menus";
import { activarEnlaces } from "./features/enlaces";
import { activarPrimerArranque } from "./features/primer-arranque";
import { activarPintorExtra } from "./features/pintor-extra";
import { activarAcomodar } from "./features/acomodar";
import { activarZoomCromo } from "./features/zoom-cromo";
import { activarEscenas } from "./features/escenas";
import { activarLineaComandos, leerLineaComandos, medirDeLaApp } from "./features/linea-comandos";
import { reiniciarCasillas } from "./features/widgets-tareas";
import { activarMecanismos } from "./features/mecanismos";
import { activarModoClase } from "./features/modo-clase";
import { activarHtmlEmbebido } from "./features/html-embebido";
import { activarPanelDocumento } from "./features/panel-documento";
import { activarFichaSistema } from "./features/ficha-sistema";
import { crearDateKit, zonaDelSistema } from "./features/dia";
import { crearCiclo, servicioTauri } from "./features/fuentes-dia";
import { crearCronistaDeLaApp, crearFuenteDelDia } from "./features/cronista";
import { retenerLlamadasHasta } from "./features/biblioteca";
import { avisoDeArranque, iniciarNube } from "./features/nube";
import { activarWidgetsDia, vistaCalendarioElegida } from "./features/widgets-dia";
import { activarWidgetMonk } from "./features/widgets-monk";
import { activarWidgetTrofeo } from "./features/widgets-trofeo";
import { activarPuenteAgentes } from "./features/puente-agentes";
import { ventanaElegida } from "./features/sensores";

const canvas = document.getElementById("lienzo") as HTMLCanvasElement;
const lienzo = new Lienzo(canvas, { colorFondo: "#f6f6f8" });
const sesion = new SesionPagina(lienzo);

activarPintorCajas();
activarTema(lienzo);
activarPintorSeccion();
activarPintorFigura();
activarPintorTexto();
activarPintorConector();
activarPintorImagen();
activarTinta();
activarPintorTabla();
activarPintorRoles();
const modoListo = iniciarNube();
retenerLlamadasHasta(modoListo);
const kit = crearDateKit(zonaDelSistema());
const cicloLocal = crearCiclo({
  servicio: servicioTauri,
  kit,
  ahora: () => new Date(),
  programar: (tarea, cadaMs) => { const id = setInterval(tarea, cadaMs); return () => clearInterval(id); },
  alVolver: (cb) => { window.addEventListener("focus", cb); return () => window.removeEventListener("focus", cb); },
  alCambiar: () => lienzo.redibujar(),
});
const ciclo = crearFuenteDelDia(cicloLocal, crearCronistaDeLaApp(kit, () => lienzo.redibujar()));
activarWidgetsDia(lienzo, { estado: () => ciclo.estado(), kit, servicio: servicioTauri, refrescar: () => ciclo.refrescarTodo() });
activarWidgetMonk();
activarWidgetTrofeo();
void modoListo.then((modo) => ciclo.encender(modo));
Object.assign(window, { __sfmapDia: { cargarUnaVez: () => modoListo.then(() => ciclo.refrescarTodo()) } });
activarSuperposiciones();
activarRenderPagina();
activarCamara(lienzo);
activarSeleccion(lienzo);
activarLazo(lienzo);
activarRuteoConector(lienzo);
activarEditorTexto(lienzo);
activarEdicion(lienzo);
activarBarraContextual(lienzo);
activarHerramientas(lienzo);
activarGoma(lienzo);
activarTintaEntrada(lienzo);
activarDialTableta(lienzo);

function abrirTexto(texto: string): number {
  const env = parse(texto);
  lienzo.cargarDocumento(env.document);
  lienzo.encuadrar(lienzo.elementos.map((e) => String(e.id)));
  return lienzo.elementos.length;
}

activarLateral(lienzo, sesion);
activarHeader(lienzo, sesion);
activarLateralSeleccion(lienzo, sesion);
activarGuardado(lienzo, sesion);
activarPortatil(lienzo, sesion);
activarAjustes(lienzo, sesion);
activarEstado(lienzo, sesion);
activarCompilador(lienzo, sesion, { ponerBoton: (f) => estadoDe(lienzo)?.ponerRecompilar(f) });
activarMinimapa(lienzo, sesion);
activarMenus(lienzo, sesion);
activarEnlaces(lienzo, sesion);
activarPanelDocumento(lienzo, sesion);
activarFichaSistema(lienzo, sesion);
activarPintorExtra(lienzo);
activarMecanismos(lienzo);
activarModoClase(lienzo);
activarHtmlEmbebido(lienzo);
activarAcomodar(lienzo);
activarZoomCromo(lienzo);
activarLineaComandos(lienzo, sesion);
activarEscenas(lienzo, sesion, { ponerCasillas: (w, cs) => reiniciarCasillas(w).push(...cs) });
const utileria = leerLineaComandos().utileria;
const listo = modoListo.then((modo) => {
  if (utileria?.modo === "medir") return medirDeLaApp(lienzo, utileria.valores);
  const aviso = avisoDeArranque(modo);
  if (aviso) window.dispatchEvent(new CustomEvent("sfmap:decir", { detail: { texto: aviso, error: true, manejado: false, origen: "nube" } }));
  return modo.tipo === "incompleta" ? undefined : activarPrimerArranque(lienzo, sesion);
});

Object.assign(window, {
  __sfmap: {
    lienzo, sesion, listo, abrirTexto, abrirPagina: (id: string) => sesion.abrir(id), cajasUltimoCuadro, renderizarAImagen,
    registrarGesto, ciclo, vistaCalendario: vistaCalendarioElegida, ventanaSensor: ventanaElegida,
  },
});
activarPuenteAgentes(lienzo, sesion, () => listo);
