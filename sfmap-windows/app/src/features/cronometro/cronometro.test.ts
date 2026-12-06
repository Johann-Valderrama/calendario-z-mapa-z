import { describe, expect, test } from "vitest";
import { correr, medir, rutaMedir, zoomPedido, type AjusteDePintor, type Banco, type ElementoMedible } from "./index";

const caja = (id: string): ElementoMedible => ({ id, tipo: "rect" });
const flecha = (id: string, desdeId: string, hastaId: string): ElementoMedible => ({ id, tipo: "connector", desdeId, hastaId });

function banco(elementos: ElementoMedible[]) {
  let t = 0;
  let ajuste: AjusteDePintor | null = null;
  const llamadas: string[] = [];
  const costo = { normal: 12, sinSombras: 9, sinTexto: 10, modoClase: 6 };
  const b: Banco = {
    nombre: "Mapa de prueba",
    elementos,
    reloj: () => t,
    pintar: () => { t += costo[ajuste ?? "normal"]; llamadas.push("pintar"); },
    pintarVacio: (fondo) => { t += fondo === "liso" ? 3 : 5; llamadas.push(`vacio:${fondo}`); },
    conAjuste: (a, f) => { ajuste = a; llamadas.push(`ajuste:${a}`); try { f(); } finally { ajuste = null; } },
    imantar: (id) => { t += 0.5; llamadas.push(`imantar:${id}`); },
    rerutear: (m, rapido) => { t += rapido ? 1.5 : 4; llamadas.push(`rerutear:${[...m]}:${rapido}`); },
    reruteaTodo: () => { t += 20; llamadas.push("todo"); },
    fijarZoom: (z) => { llamadas.push(`zoom:${z}`); },
  };
  return { b, llamadas };
}

const MAPA = [caja("a"), caja("b"), caja("c"), flecha("f1", "a", "b"), flecha("f2", "a", "c"), flecha("f3", "b", "a")];

describe("cronometro del arrastre (D-1.8, Mapa Z --medir <page_id>)", () => {
  test("imprime las lineas del original con los milisegundos de cada pieza", () => {
    const { b } = banco(MAPA);
    expect(medir(b)).toEqual([
      "MEDIR página 'Mapa de prueba' · 6 elementos (3 conectores)",
      "MEDIR desglose · suelo=3.00ms retícula=2.00ms elementos=7.00ms (6 elementos)",
      "MEDIR texto = 2.00ms de los elementos",
      "MEDIR sombras = 3.00ms de los elementos",
      "MEDIR modo clase (F5) = 6.00ms  (50% del normal)",
      "MEDIR se arrastra 'a' con 3 flechas colgando",
      "MEDIR pintar=12.00ms imantar=0.50ms rerutear(rapido)=1.50ms rerutear(bueno)=4.00ms reruteaTodo=20.00ms",
      "MEDIR fotograma de arrastre ≈ 14.00ms  (presupuesto 8.3ms a 120Hz)",
    ]);
  });

  test("calienta antes de medir y repite cada pieza las veces del original", () => {
    const { b, llamadas } = banco(MAPA);
    medir(b);
    const veces = (p: string) => llamadas.filter((l) => l === p).length;
    expect([veces("pintar"), veces("vacio:liso"), veces("vacio:puntos"), veces("imantar:a"), veces("rerutear:a:true"), veces("rerutear:a:false"), veces("todo")])
      .toEqual([3 + 10 + 10 + 10 + 10, 3 + 10, 10, 50, 50, 10, 5]);
    expect(llamadas.filter((l) => l.startsWith("ajuste:"))).toEqual(["ajuste:sinSombras", "ajuste:sinTexto", "ajuste:modoClase"]);
  });

  test("con --zoom fija la escala antes de pintar y lo dice", () => {
    const { b, llamadas } = banco(MAPA);
    const l = medir(b, 0.5);
    expect(l[1]).toBe("MEDIR zoom fijado en 0.50 (cámara centrada en el encuadre)");
    expect(llamadas[0]).toBe("zoom:0.5");
  });

  test("arrastra la caja con mas flechas colgando y, en empate, la primera", () => {
    const { b, llamadas } = banco([caja("x"), caja("y"), flecha("f", "x", "y")]);
    expect(medir(b).find((l) => l.includes("se arrastra"))).toBe("MEDIR se arrastra 'x' con 1 flechas colgando");
    expect(llamadas).toContain("rerutear:x:true");
    const solo = banco([flecha("f", "p", "q")]);
    expect(medir(solo.b).find((l) => l.includes("se arrastra"))).toBe("MEDIR se arrastra '?' con 0 flechas colgando");
  });

  test("los argumentos --medir y --zoom se leen como en el original", () => {
    expect(rutaMedir(["sfmap", "--medir", "abc"])).toBe("abc");
    expect(rutaMedir(["sfmap", "--medir"])).toBeNull();
    expect(rutaMedir(["sfmap"])).toBeNull();
    expect(zoomPedido(["--medir", "a", "--zoom", "1.5"])).toBe(1.5);
    expect(zoomPedido(["--zoom", "0"])).toBeNull();
    expect(zoomPedido(["--zoom", "x"])).toBeNull();
    expect(zoomPedido(["--zoom"])).toBeNull();
  });

  test("correr carga la pagina, imprime y, si no la puede abrir, dice MEDIR_ERROR", async () => {
    const lineas: string[] = [];
    await correr("p1", async () => banco(MAPA).b, null, (l) => lineas.push(l));
    expect(lineas).toHaveLength(8);
    const fallo: string[] = [];
    await correr("p2", async () => { throw new Error("no existe la página p2"); }, null, (l) => fallo.push(l));
    expect(fallo).toEqual(["MEDIR_ERROR Error: no existe la página p2"]);
  });
});
