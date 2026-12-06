import { describe, expect, it } from "vitest";
import { validarEnvoltorio, type Elemento, type Json } from "../modelo";
import prueba from "./documento-prueba.json";
import {
  baseCodigo, cabeceraHtml, estiloCodigo, etiquetaLenguaje, lineasCodigo, nombreHtml, rutaHtmlLocal, urlEmbed,
} from "./datos";

const elementos = (prueba as unknown as { document: { elements: Elemento[] } }).document.elements;
const por = (id: string) => elementos.find((e) => e.id === id)!;

describe("bloque de codigo (PintorExtra.swift:124-154)", () => {
  it("parte el codigo por salto de linea y conserva las vacias", () => {
    expect(lineasCodigo(por("code:ts"))).toEqual(["function saludar(nombre: string) {", "  return `Hola, ${nombre}`;", "}", "", "saludar(\"mundo\");"]);
    expect(lineasCodigo({ id: "c", type: "code" } as Elemento)).toEqual([""]);
  });
  it("la etiqueta va en mayusculas y vacia no se pinta", () => {
    expect(etiquetaLenguaje(por("code:ts"))).toBe("TS");
    expect(etiquetaLenguaje(por("code:sin"))).toBe("");
    expect(etiquetaLenguaje(por("code:largo"))).toBe("TYPESCRIPT");
  });
  it("baseline: y + 18 + i * tamano*1.5 + tamano*0.8", () => {
    expect(baseCodigo(40, 0, 14)).toBeCloseTo(40 + 18 + 11.2);
    expect(baseCodigo(40, 2, 14)).toBeCloseTo(40 + 18 + 42 + 11.2);
  });
  it("estilo: lee style y cae a 16/500", () => {
    expect(estiloCodigo(por("code:ts"))).toEqual({ peso: 500, tamano: 14, cursiva: false, espaciado: 0 });
    expect(estiloCodigo({ id: "c", type: "code" } as Elemento)).toEqual({ peso: 500, tamano: 16, cursiva: false, espaciado: 0 });
  });
});

describe("embed (PintorExtra.swift:219-270)", () => {
  it("solo doc:<x>.html/.htm es HTML local; la ancla no cuenta", () => {
    expect(rutaHtmlLocal(por("embed:doc"))).toBe("informes/resumen.html");
    expect(rutaHtmlLocal(por("embed:web"))).toBeUndefined();
    const e = (url: string) => ({ id: "e", type: "embed", url }) as Elemento;
    expect(rutaHtmlLocal(e("doc:a/b.HTM#seccion"))).toBe("a/b.HTM#seccion");
    expect(rutaHtmlLocal(e("doc:a/b.md"))).toBeUndefined();
    expect(rutaHtmlLocal(e("https://x.com/a.html"))).toBeUndefined();
    expect(rutaHtmlLocal({ id: "e", type: "image", url: "doc:a.html" } as Elemento)).toBeUndefined();
  });
  it("cabecera, nombre y url con sus defaults", () => {
    expect(cabeceraHtml(1440)).toBe(48);
    expect(nombreHtml(por("embed:doc"))).toBe("Resumen mensual");
    expect(nombreHtml({ id: "e", type: "embed" } as Elemento)).toBe("HTML interactivo");
    expect(urlEmbed(por("embed:web"))).toBe("https://ejemplo.com/pagina");
    expect(urlEmbed({ id: "e", type: "embed" } as Elemento)).toBe("");
  });
});

describe("documento de prueba", () => {
  it("los bloques de codigo son validos para el formato; los embeds no (SPEC 1.11: no son portatiles)", () => {
    const j = prueba as unknown as { document: { elements: Json[] } };
    const soloCodigo = { ...prueba, document: { ...j.document, elements: j.document.elements.filter((e) => (e as Elemento).type === "code") } };
    expect(validarEnvoltorio(soloCodigo as unknown as Json).ok).toBe(true);
    expect(validarEnvoltorio(prueba as unknown as Json).ok).toBe(false);
  });
});
