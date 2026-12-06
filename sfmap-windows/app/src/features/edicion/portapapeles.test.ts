import { describe, expect, it } from "vitest";
import { contenidoDeEvento, elegir, mimeDe } from "./portapapeles";

const archivo = (type: string, nombre: string) => ({ type, name: nombre }) as unknown as File;

const evento = (datos: Record<string, string>, files: File[], items: unknown[] = []) =>
  ({ items, files, getData: (t: string) => datos[t] ?? "" }) as unknown as DataTransfer;

describe("pegar un archivo de imagen copiado en el Explorador o el Finder (A-10.9)", () => {
  it("toma la imagen de clipboardData.files y le gana al texto con la ruta", () => {
    const jpg = archivo("image/jpeg", "foto.jpg");
    const e = elegir(contenidoDeEvento(evento({ "text/plain": "C:\\fotos\\foto.jpg" }, [jpg])));
    expect(e).toEqual({ tipo: "imagen", imagen: jpg });
  });

  it("toma la imagen de un item de tipo file", () => {
    const png = archivo("image/png", "a.png");
    const item = { kind: "file", type: "image/png", getAsFile: () => png };
    expect(elegir(contenidoDeEvento(evento({}, [], [item])))).toEqual({ tipo: "imagen", imagen: png });
  });

  it("elige la primera imagen cuando se copian varios archivos", () => {
    const pdf = archivo("application/pdf", "x.pdf");
    const gif = archivo("image/gif", "b.gif");
    expect(elegir(contenidoDeEvento(evento({}, [pdf, gif])))).toEqual({ tipo: "imagen", imagen: gif });
  });

  it("un archivo que no es imagen sigue la prioridad de siempre", () => {
    const pdf = archivo("application/pdf", "x.pdf");
    expect(elegir(contenidoDeEvento(evento({ "text/plain": "C:\\x.pdf" }, [pdf])))).toEqual({ tipo: "texto", texto: "C:\\x.pdf" });
    expect(elegir(contenidoDeEvento(evento({}, [pdf])))).toBeNull();
  });
});

describe("tipo de la imagen que devuelve Rust", () => {
  const con = (...b: number[]) => Uint8Array.from([...b, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const texto = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

  it("distingue las firmas de los formatos de archivo", () => {
    expect(mimeDe(con(0x89, 0x50, 0x4e, 0x47))).toBe("image/png");
    expect(mimeDe(con(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(mimeDe(con(0x42, 0x4d))).toBe("image/bmp");
    expect(mimeDe(Uint8Array.from(texto("GIF89a")))).toBe("image/gif");
    expect(mimeDe(Uint8Array.from([...texto("RIFF"), 1, 2, 3, 4, ...texto("WEBP")]))).toBe("image/webp");
    expect(mimeDe(Uint8Array.from([0, 0, 0, 24, ...texto("ftypheic")]))).toBe("image/heic");
    expect(mimeDe(con(0x49, 0x49, 0x2a, 0x00))).toBe("image/tiff");
  });
});
