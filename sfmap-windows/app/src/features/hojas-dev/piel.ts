import type { Elemento } from "../modelo";
import { pintarPaginaFija } from "../foto";
import { temaPorNombre } from "../tema";
import { guardarPng, resolverRuta, type Entorno } from "./salida";

const ANCHO = 1500;
const ALTO = 760;

function forma(id: string, rol: string, x: number, y: number, w: number, h: number, tinte: string, extra: Record<string, unknown> = {}): Elemento {
  return {
    id, type: "shape", shape: "rect", role: rol, tint: tinte, x, y, width: w, height: h, rotation: 0, zIndex: 1, opacity: 1,
    locked: false, version: 1, createdAt: 0, updatedAt: 0, ...extra,
  } as Elemento;
}

export function elementosPiel(): Elemento[] {
  return [
    forma("c1", "circulo", 40, 40, 230, 130, "morado", { rotulo: "El canal único" }),
    forma("c2", "circulo", 40, 200, 230, 130, "ambar", { rotulo: "La venta" }),
    forma("m1", "momentum", 320, 40, 700, 250, "morado", {
      momentum: { items: ["1 video", "3/sem", "cadencia", "audiencia", "demanda"], pie: "La cadencia compone: el mismo esfuerzo, cada vez más superficie." },
    }),
    forma("t1", "termometro", 320, 330, 130, 330, "ambar", { termometro: { pct: 20, rotulo: "Día 1" } }),
    forma("t2", "termometro", 470, 330, 130, 330, "ambar", { termometro: { pct: 60, rotulo: "Día 5" } }),
    forma("t3", "termometro", 620, 330, 130, 330, "ambar", { termometro: { pct: 90, rotulo: "Día 7" } }),
    forma("t4", "termometro", 770, 330, 130, 330, "neutro", { termometro: { rotulo: "sin medir" } }),
    forma("p1", "parrilla", 1060, 40, 400, 250, "morado", {
      parrilla: { celdas: ["YouTube", "Landing", "About", "Correo", "Anuncios", "Checkout", "Onboarding", "Feed", "Clases"], columnas: 3, tam: 15 },
    }),
    forma("p2", "parrilla", 960, 330, 500, 330, "ambar", {
      parrilla: { celdas: ["Diagnóstico", "VSL", "Llamada", "Oferta", "90 días", "Installer", "Sales Kit", "Testimonio"], columnas: 2, tam: 17 },
    }),
  ];
}

export async function ejecutarPiel(valores: Record<string, string>, entorno: Entorno): Promise<{ lineas: string[]; errores: string[] }> {
  const base = resolverRuta(await entorno.cwd(), valores.nombre ?? "piel");
  const errores: string[] = [];
  for (const tema of ["oscuro", "claro"] as const) {
    const salida = `${base}-${tema}.png`;
    const canvas = await pintarPaginaFija(elementosPiel(), { ancho: ANCHO, alto: ALTO, centroX: 750, centroY: 350, zoom: 1, tema: temaPorNombre(tema) });
    await guardarPng(entorno, salida, canvas);
    errores.push(`[sfmap] PIEL → ${salida} · tema ${tema}`);
  }
  return { lineas: [], errores };
}
