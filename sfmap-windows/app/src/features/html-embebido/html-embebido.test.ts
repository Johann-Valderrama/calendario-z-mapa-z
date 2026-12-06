import { describe, expect, it } from "vitest";
import type { EventoPuntero, Lienzo } from "../lienzo";
import type { Elemento } from "../modelo";
import { altoLogico, elegirEmbed, enVista, ligaDesdeHtml, marco, type Vista } from "./geometria";
import { gestoActivar, gestoTocar, PRIORIDAD_ACTIVAR } from "./gesto";
import { pintarPrevia } from "./vista-previa";

const embed = (id: string, x: number, y: number, url = `doc:${id}.html`, w = 720, h = 450) =>
  ({ id, type: "embed", url, x, y, width: w, height: h }) as Elemento;
const V: Vista = { x: 0, y: 0, zoom: 1, ancho: 1000, alto: 800 };

describe("marco del embed (EmbedHTML.swift:55-59)", () => {
  it("(caja - camara) * zoom + viewport/2", () => {
    expect(marco({ x: 100, y: 50, width: 720, height: 450 }, { ...V, x: 20, y: 10, zoom: 2 }))
      .toEqual({ x: 660, y: 480, width: 1440, height: 900 });
  });
  it("viewport logico de 1440 de ancho: el alto sigue la proporcion de la caja", () => {
    expect(altoLogico(embed("a", 0, 0))).toBe(900);
    expect(altoLogico({ ...embed("a", 0, 0), width: 0 })).toBe(1440 * 450);
  });
  it("visible solo si toca la vista (NSRect.intersects: area positiva)", () => {
    expect(enVista({ x: -10, y: 0, width: 20, height: 20 }, V)).toBe(true);
    expect(enVista({ x: 1000, y: 0, width: 20, height: 20 }, V)).toBe(false);
    expect(enVista({ x: -20, y: 0, width: 20, height: 20 }, V)).toBe(false);
  });
});

describe("eleccion del embed visible (main.swift:1684-1692)", () => {
  const els = [embed("lejos", 5000, 0), embed("web", 0, 0, "https://x.com"), embed("a", -100, -100), embed("b", 100, 100)];
  it("preferido primero, aunque no se vea", () => {
    expect(elegirEmbed(els, V, null, "lejos")?.id).toBe("lejos");
  });
  it("conserva el actual si sigue visible; si no, el primero visible", () => {
    expect(elegirEmbed(els, V, "b")?.id).toBe("b");
    expect(elegirEmbed(els, V, "lejos")?.id).toBe("a");
    expect(elegirEmbed(els, V, null)?.id).toBe("a");
  });
  it("un embed web o un doc: que no es HTML no es candidato", () => {
    expect(elegirEmbed([embed("w", 0, 0, "https://x.com/a.html"), embed("m", 0, 0, "doc:a.md")], V, null)).toBeUndefined();
  });
});

describe("enlaces que salen del HTML (DocumentoHTML.swift:106-126)", () => {
  const O = "http://sfmapdoc.localhost";
  it("un .md/.html de la misma carpeta abre como doc: relativo a Documentos, con su ancla", () => {
    expect(ligaDesdeHtml(`${O}/tok/otro.md#s`, O, "tok", "informes")).toBe("doc:informes/otro.md#s");
    expect(ligaDesdeHtml(`${O}/tok/sub/x%20y.html`, O, "tok", "")).toBe("doc:sub/x y.html");
  });
  it("https y http van al navegador; el resto no hace nada", () => {
    expect(ligaDesdeHtml("https://ejemplo.com/a", O, "tok", "")).toBe("https://ejemplo.com/a");
    expect(ligaDesdeHtml("http://ejemplo.com/", O, "tok", "")).toBe("http://ejemplo.com/");
    expect(ligaDesdeHtml("file:///C:/Windows/win.ini", O, "tok", "")).toBeNull();
    expect(ligaDesdeHtml(`${O}/tok/imagen.png`, O, "tok", "")).toBeNull();
    expect(ligaDesdeHtml(`${O}/otro/a.html`, O, "tok", "")).toBeNull();
    expect(ligaDesdeHtml("javascript:alert(1)", O, "tok", "")).toBeNull();
  });
});

function evento(t: number, x = 10, y = 10, boton = 0): EventoPuntero {
  return { tipo: "pulsar", boton, botones: 1, pantalla: { x, y }, mundo: { x, y }, tiempo: t } as EventoPuntero;
}

function lienzoFalso(bajo: Elemento | null, herramienta = "seleccionar") {
  const puestos: string[][] = [];
  return {
    l: { herramienta, elementoEn: () => bajo, seleccion: { poner: (ids: Iterable<string>) => puestos.push([...ids]) } } as unknown as Lienzo,
    puestos,
  };
}

describe("doble clic activa el HTML (Lienzo.swift:1214-1219)", () => {
  it("el segundo clic rapido sobre un embed HTML lo selecciona, lo activa y se traga el clic", () => {
    const activados: string[] = [];
    const g = gestoActivar((_l, id) => activados.push(id));
    const { l, puestos } = lienzoFalso(embed("h", 0, 0));
    expect(g.pulsar!(evento(1000), l)).toBeNull();
    expect(g.pulsar!(evento(1200), l)).toEqual({});
    expect(activados).toEqual(["h"]);
    expect(puestos).toEqual([["h"]]);
    expect(g.prioridad).toBe(PRIORIDAD_ACTIVAR);
  });
  it("lento, lejos, otra herramienta, embed web o boton derecho: no activa", () => {
    const casos: [Elemento | null, string, EventoPuntero, EventoPuntero][] = [
      [embed("h", 0, 0), "seleccionar", evento(1000), evento(1400)],
      [embed("h", 0, 0), "seleccionar", evento(1000), evento(1100, 30, 30)],
      [embed("h", 0, 0), "pen", evento(1000), evento(1100)],
      [embed("w", 0, 0, "https://x.com"), "seleccionar", evento(1000), evento(1100)],
      [embed("h", 0, 0), "seleccionar", evento(1000, 10, 10, 2), evento(1100, 10, 10, 2)],
      [null, "seleccionar", evento(1000), evento(1100)],
    ];
    for (const [bajo, herr, a, b] of casos) {
      const activados: string[] = [];
      const g = gestoActivar((_l, id) => activados.push(id));
      const { l } = lienzoFalso(bajo, herr);
      g.pulsar!(a, l);
      expect(g.pulsar!(b, l)).toBeNull();
      expect(activados).toEqual([]);
    }
  });
  it("un tercer clic no vuelve a contar como doble", () => {
    const activados: string[] = [];
    const g = gestoActivar((_l, id) => activados.push(id));
    const { l } = lienzoFalso(embed("h", 0, 0));
    g.pulsar!(evento(1000), l); g.pulsar!(evento(1100), l); g.pulsar!(evento(1200), l);
    expect(activados).toEqual(["h"]);
  });
});

describe("vista previa en el lienzo (PintorExtra.swift:226-231)", () => {
  it("la imagen ocupa la caja bajo la cabecera de 48/1440 del ancho y el borde se repinta encima", () => {
    const llamadas: unknown[][] = [];
    const ctx = new Proxy({}, {
      get: (_t, k) => (k === "strokeStyle" || k === "lineWidth" ? undefined : (...a: unknown[]) => llamadas.push([k, ...a])),
      set: (_t, k, v) => { llamadas.push([k, v]); return true; },
    }) as unknown as CanvasRenderingContext2D;
    const imagen = {} as CanvasImageSource;
    pintarPrevia(ctx, embed("h", 100, 50, "doc:h.html", 720, 450), imagen, "#ccc");
    expect(llamadas.find((l) => l[0] === "drawImage")).toEqual(["drawImage", imagen, 100, 74, 720, 426]);
    const orden = llamadas.map((l) => l[0]);
    expect(orden.indexOf("strokeRect")).toBeGreaterThan(orden.indexOf("drawImage"));
    expect(llamadas).toContainEqual(["strokeStyle", "#ccc"]);
  });
});

describe("tocar el lienzo desactiva (main.swift:598-599, Lienzo.swift:1178)", () => {
  it("todo clic izquierdo avisa y deja seguir el reparto", () => {
    let n = 0;
    const g = gestoTocar(() => n++);
    expect(g.pulsar!(evento(1), {} as Lienzo)).toBeNull();
    g.pulsar!(evento(2, 0, 0, 2), {} as Lienzo);
    expect(n).toBe(1);
  });
});
