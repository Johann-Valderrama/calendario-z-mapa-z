export {
  Camara, ZOOM_MIN, ZOOM_MAX, ZOOM_MAX_ENCUADRE, MARGENES_UI, acotarZoom,
  type EstadoCamara, type Margenes,
} from "./nucleo/camara";
export {
  rect, centro, inflar, contiene, intersecta, union, unionDe, caja, cajaVisualBase, contornoFigura, dentroFigura,
  estaGirado, aLocal, aMundoDe, cajaConGiro, distanciaASegmento, puntosDe, cajaDePuntos,
  type Punto, type Rect,
} from "./nucleo/geometria";
export {
  AGARRE_PX, cajaVisual, contieneBase, tocaElemento, porZDescendente, elegir, elegirTodos, conCentroEn,
  type OpcionesHit,
} from "./nucleo/hittest";
export {
  PilaComandos, DocumentoVivo, deshacerEnrutado, compuesto, diferencia, aplicarParche, comandoParche, parcheVacio, igualJson,
  type Comando, type Parche,
} from "./nucleo/comandos";
export { Seleccion } from "./nucleo/seleccion";
export {
  normalizarPresion, normalizarInclinacion, clasificarRueda, factorRueda, deltaPellizcoMac, deltaEnPx, parsearCombo, casa, teclaDeCodigo,
  type Modificadores, type Dispositivo, type Muestra, type EventoPuntero, type EventoRueda, type ClaseRueda,
  type EventoTecla, type Combo,
} from "./nucleo/entrada";
export { CacheImagenes, type EstadoImagen, type Decodificador } from "./nucleo/imagenes";
export {
  registrarPintor, pintorDe, registrarHerramienta, herramientaDe, listarHerramientas, registrarGesto, listarGestos,
  registrarAtajo, listarAtajos, registrarSuperposicion, listarSuperposiciones, registrarFiltroPintado, registrarFondo,
  alCambiarRegistro,
  type Pintor, type CapaElemento, type InfoPintado, type AjustePintado, type FiltroPintado, type PintorFondo,
  type Superposicion, type Herramienta, type Gesto, type Captura, type Atajo, type DeshacerDeFoco,
} from "./nucleo/registro";
export { dibujarEscena, tocaVista, HOLGURA_VISTA, type Escena, type EstadisticasCuadro } from "./nucleo/render";
export { renderizarAImagen, aPng, TOPE_PIXELES, ErrorRender, type OpcionesRender, type ImagenRender } from "./nucleo/fuera-de-pantalla";
export { Lienzo, type EventosLienzo, type OpcionesLienzo } from "./nucleo/lienzo";
export { SesionPagina, type Almacen, type EstadoGuardado } from "./nucleo/sesion";
