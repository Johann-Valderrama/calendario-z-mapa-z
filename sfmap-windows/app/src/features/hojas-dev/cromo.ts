import { crear, crearCarpeta, rutas } from "../biblioteca";
import type { lateralDe } from "../lateral";
import { conElementos, type Documento, type Elemento } from "../modelo";
import { pintarPaginaFija } from "../foto";
import { temaPorNombre } from "../tema";
import { capturarDom, conservarAlmacen, dormir } from "./dom";
import { guardarPng, lienzoNuevo, resolverRuta, unir, type Aplicacion, type Entorno } from "./salida";

const ANCHO = 900;
const ALTO = 620;
const PANEL = 236;
const CAMARA = { x: 100, y: 150, zoom: 0.85 };

function caja(id: string, x: number, y: number, texto: string, rol: string): Elemento {
  return {
    id, type: "shape", shape: "rect", role: rol, x, y, width: 230, height: 92, rotation: 0, zIndex: 1, opacity: 1,
    locked: false, version: 1, createdAt: 0, updatedAt: 0, text: [{ role: "title", lines: [texto] }],
  } as Elemento;
}

function muestras(): Elemento[] {
  const conector = {
    id: "c1", type: "connector", fromId: "a", toId: "b", edgeClass: "flujo", x: 0, y: 0, width: 0, height: 0, rotation: 0, zIndex: 0,
    opacity: 1, locked: false, version: 1, createdAt: 0, updatedAt: 0,
  } as Elemento;
  return [caja("a", 120, 40, "SF Engine · diagnosticar", "card"), caja("b", 120, 220, "El Protocolo", "module"), conector];
}

const documentoDe = (els: Elemento[]): Documento => conElementos({ schemaVersion: 4, elements: [] } as unknown as Documento, els, CAMARA);

async function montarBiblioteca(): Promise<string> {
  const f1 = await crearCarpeta("The Machinery");
  const f2 = await crearCarpeta("Contenido");
  await crearCarpeta("Accelerator");
  await crear("El Camino v3", f1.id);
  const activa = await crear("La Máquina en Frío", f1.id, documentoDe(muestras()));
  await crear("Escalera de valor", f1.id);
  await crear("Scaling laws · los dos relojes", f2.id);
  await crear("Notas sueltas", null);
  return activa.id;
}

function colocarComoLaHoja(): void {
  const por = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const zoom = por("estado-zoom");
  if (zoom) { zoom.textContent = "100%"; zoom.dataset.nominal = "true"; }
  for (const id of ["estado-deshacer", "estado-rehacer"]) por(id)?.removeAttribute("disabled");
  const rail = por("rail");
  if (rail) { rail.style.left = `${PANEL + 20}px`; rail.style.top = "91px"; }
  const minimapa = por("minimapa");
  if (minimapa) minimapa.style.left = `${PANEL + 16}px`;
  const cabecera = por("header-contenido");
  if (cabecera) cabecera.style.left = "78px";
}

export async function ejecutarCromo(valores: Record<string, string>, entorno: Entorno, app: Aplicacion): Promise<{ lineas: string[]; errores: string[] }> {
  const lateral = (window as unknown as { __sfmapLateral?: ReturnType<typeof lateralDe> }).__sfmapLateral;
  const salida = valores.salida ? resolverRuta(await entorno.cwd(), valores.salida) : unir(await entorno.temporal(), "cromo.png");
  if (!(await rutas()).aislada) return { lineas: ["CROMO_ERROR la hoja crea paginas de muestra: pasa --local-dir con una carpeta desechable"], errores: [] };
  const restaurar = conservarAlmacen();
  try {
    if (!lateral) return { lineas: ["CROMO_ERROR el panel lateral no esta montado"], errores: [] };
    const activa = await montarBiblioteca();
    await lateral.refrescar(true);
    lateral.ponerAncho(PANEL);
    lateral.ponerAbierto(true);
    await lateral.abrirPagina(activa);
    await lateral.irAEspacio(null);
    app.lienzo.ponerHerramienta("rect");

    const { canvas: hoja, ctx } = lienzoNuevo(ANCHO * 2, ALTO);
    for (const [i, nombre] of (["claro", "oscuro"] as const).entries()) {
      const tema = temaPorNombre(nombre);
      app.lienzo.ponerTema(tema);
      app.lienzo.cuadro();
      await dormir(300);
      const tablero = await pintarPaginaFija(app.lienzo.elementos, { ancho: ANCHO, alto: ALTO, centroX: CAMARA.x, centroY: CAMARA.y, zoom: CAMARA.zoom, tema });
      colocarComoLaHoja();
      const mitad = await capturarDom(ANCHO, ALTO, new Map([[app.lienzo.canvas, tablero]]));
      ctx.drawImage(mitad, i * ANCHO, 0);
    }
    await guardarPng(entorno, salida, hoja);
    return { lineas: [`CROMO_OK ${salida} ${hoja.width}x${hoja.height}`], errores: [] };
  } finally {
    restaurar();
  }
}
