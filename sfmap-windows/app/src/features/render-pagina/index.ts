import { exportarPagina, limitesPagina } from "./pagina";

export { limitesPagina, exportarPagina, MARGEN_PAGINA, type OpcionesExportarPagina } from "./pagina";

export function activarRenderPagina(): void {
  Object.assign(globalThis, { __sfmapRenderPagina: { limitesPagina, exportarPagina } });
}
