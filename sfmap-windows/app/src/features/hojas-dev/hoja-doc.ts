import { activarPanelDocumento, panelDocumentoDe } from "../panel-documento";
import { temaPorNombre } from "../tema";
import { capturarDom, conservarAlmacen, dormir } from "./dom";
import { guardarPng, lienzoNuevo, resolverRuta, unir, type Aplicacion, type Entorno } from "./salida";

const ANCHO = 520;
const ALTO = 900;

export async function ejecutarHojaDoc(valores: Record<string, string>, entorno: Entorno, app: Aplicacion): Promise<{ lineas: string[]; errores: string[] }> {
  const relativa = valores.relativa;
  if (!relativa) return { lineas: ["HOJADOC_ERROR falta la ruta del documento: --hoja-doc <ruta.md> [salida.png]"], errores: [] };
  const salida = valores.salida ? resolverRuta(await entorno.cwd(), valores.salida) : unir(await entorno.temporal(), "doc.png");
  const restaurar = conservarAlmacen();
  let solo: HTMLStyleElement | null = null;
  try {
    let markdown: string | null = null;
    try {
      markdown = (await entorno.leerTexto(resolverRuta(await entorno.cwd(), relativa))).replace(/\r\n/g, "\n");
    } catch { }
    activarPanelDocumento(app.lienzo, app.sesion, { leerTexto: async () => markdown ?? "", abrirHtml: async () => { throw new Error("sin html"); } });
    const panel = panelDocumentoDe(app.lienzo);
    if (!panel) return { lineas: ["HOJADOC_ERROR el panel de documentos no se pudo montar"], errores: [] };
    panel.ponerActivos(true);
    const nombre = relativa.split(/[\\/]/).pop() ?? relativa;
    solo = document.createElement("style");
    solo.textContent = ".sfd-banda{display:none!important}.sfd-panel{top:0!important}";
    document.head.append(solo);
    const { canvas: hoja, ctx } = lienzoNuevo(ANCHO * 2, ALTO);
    for (const [i, tema] of (["claro", "oscuro"] as const).entries()) {
      app.lienzo.ponerTema(temaPorNombre(tema));
      app.lienzo.cuadro();
      panel.abrirContenido(markdown ?? `No encontré ${relativa}`, nombre, relativa);
      document.querySelector<HTMLElement>(".sfd-capa")?.style.setProperty("--sfd-ancho", `${ANCHO}px`);
      await dormir(300);
      ctx.drawImage(await capturarDom(ANCHO, ALTO), i * ANCHO, 0);
    }
    await guardarPng(entorno, salida, hoja);
    return { lineas: [`HOJADOC_${markdown === null ? "FALLO" : "OK"} ${salida} ${hoja.width}x${hoja.height} · ${relativa}`], errores: [] };
  } finally {
    solo?.remove();
    restaurar();
  }
}
