import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { pintarSelloEnlace } from "../superposiciones";
import { temaClaro } from "../tema";
import { centroMarca, enMarca, esVideo, leerEnlace, permiteEnlace, radioMarca } from "./destino";
import { irA, type Puertas } from "./navegar";

const caja = (o: Record<string, unknown> = {}) => ({ id: "a", type: "shape", x: 100, y: 200, width: 80, height: 40, link: "page:x", ...o }) as Elemento;

describe("leerEnlace (Enlace.swift:86-124)", () => {
  it("page: y node: con su id; node: no admite espacios", () => {
    expect(leerEnlace("page:abc-123")).toEqual({ tipo: "pagina", id: "abc-123" });
    expect(leerEnlace("  PAGE: abc ")).toEqual({ tipo: "pagina", id: "abc" });
    expect(leerEnlace("node:n_7")).toEqual({ tipo: "elemento", id: "n_7" });
    expect(leerEnlace("node:dos palabras")).toBeNull();
    expect(leerEnlace("page:")).toBeNull();
  });
  it("sin :// se asume https; un video se reconoce por extension o anfitrion", () => {
    expect(leerEnlace("ejemplo.com")).toEqual({ tipo: "web", url: "https://ejemplo.com/" });
    expect(leerEnlace("https://a.test/x?y=1&z=2")).toEqual({ tipo: "web", url: "https://a.test/x?y=1&z=2" });
    expect(leerEnlace("https://youtu.be/abc")?.tipo).toBe("video");
    expect(leerEnlace("video:cdn.test/clip.mp4")?.tipo).toBe("video");
    expect(esVideo("HTTPS://X.TEST/A.WEBM")).toBe(true);
    expect(esVideo("https://x.test/pagina")).toBe(false);
  });
  it("doc: sin `..` y quita las / iniciales; app: con vista opcional", () => {
    expect(leerEnlace("doc:///sop/ventas.md")).toEqual({ tipo: "documento", ruta: "sop/ventas.md" });
    expect(leerEnlace("doc:../secreto.md")).toBeNull();
    expect(leerEnlace("app:SFCal?vista=semana")).toEqual({ tipo: "app", nombre: "sfcal", vista: "semana" });
    expect(leerEnlace("app:todoist")).toEqual({ tipo: "app", nombre: "todoist", vista: null });
  });
  it("vacio o basura: no se entiende", () => {
    expect(leerEnlace("")).toBeNull();
    expect(leerEnlace("   ")).toBeNull();
    expect(leerEnlace(undefined)).toBeNull();
    expect(leerEnlace("http://")).toBeNull();
  });
});

describe("permiteEnlace (DocumentosLienzo.permite)", () => {
  it("todo menos doc: sin documentos activos, y lo vacio", () => {
    expect(permiteEnlace("page:abc")).toBe(true);
    expect(permiteEnlace("https://a.test")).toBe(true);
    expect(permiteEnlace("app:sfcal")).toBe(true);
    expect(permiteEnlace("doc:sop.md")).toBe(false);
    expect(permiteEnlace("doc:sop.md", false)).toBe(false);
    expect(permiteEnlace("doc:sop.md", true)).toBe(true);
    expect(permiteEnlace("  ")).toBe(false);
    expect(permiteEnlace(undefined)).toBe(false);
  });
});

describe("la marca: la geometria del gesto es la que pinta el sello", () => {
  it("el centro de la marca coincide con el que pinta pintarSelloEnlace, a cualquier zoom", () => {
    for (const zoom of [0.5, 1, 2.5]) {
      const e = caja({ link: "https://a.test" });
      const llamadas: unknown[][] = [];
      const ctx2 = new Proxy({}, { get: (_, k: string) => (...a: unknown[]) => { if (k === "ellipse") llamadas.push(a); }, set: () => true }) as unknown as CanvasRenderingContext2D;
      pintarSelloEnlace(ctx2, e, zoom, temaClaro);
      const c = centroMarca(e, zoom);
      expect(llamadas[0].slice(0, 3)).toEqual([c.x, c.y, radioMarca(zoom)]);
    }
  });
  it("enMarca: dentro del radio mas 2 px de pantalla; fuera no", () => {
    const e = caja();
    const c = centroMarca(e, 1);
    expect(c).toEqual({ x: 180 - 7 - 6, y: 200 + 7 + 6 });
    expect(enMarca(e, c, 1)).toBe(true);
    expect(enMarca(e, { x: c.x + 9, y: c.y }, 1)).toBe(true);
    expect(enMarca(e, { x: c.x + 9.5, y: c.y }, 1)).toBe(false);
    expect(enMarca(e, { x: centroMarca(e, 2).x + 4.5, y: centroMarca(e, 2).y }, 2)).toBe(true);
    expect(enMarca(e, { x: centroMarca(e, 2).x + 5, y: centroMarca(e, 2).y }, 2)).toBe(false);
  });
});

function puertas(sobre: Partial<Puertas> = {}) {
  const v = { docs: [] as string[], paginas: [] as string[], zonas: [] as string[], urls: [] as string[], dichos: [] as [string, boolean][] };
  const p: Puertas = {
    paginaActual: () => "actual",
    existePagina: (id) => ["actual", "otra"].includes(id),
    abrirPagina: async (id) => { v.paginas.push(id); return true; },
    existeElemento: (id) => id === "n1",
    enfocar: (id) => { v.zonas.push(id); },
    abrirUrl: async (u) => { v.urls.push(u); },
    abrirDocumento: (r) => { v.docs.push(r); },
    abrirApp: async () => {},
    decir: (t, e) => { v.dichos.push([t, e]); },
    ...sobre,
  };
  return { p, v };
}

describe("irA (main.swift:764-805)", () => {
  it("page: abre otra pagina; la misma o una que no existe, avisa", async () => {
    const a = puertas();
    await irA("page:otra", a.p);
    expect(a.v.paginas).toEqual(["otra"]);
    await irA("page:actual", a.p);
    expect(a.v.dichos).toEqual([["ya estás en ese lienzo", false]]);
    await irA("page:fantasma", a.p);
    expect(a.v.paginas).toEqual(["otra"]);
    expect(a.v.dichos[1]).toEqual(["⚠︎ no encontré ese lienzo", true]);
  });
  it("node: enfoca la zona o avisa que no la encontro", async () => {
    const a = puertas();
    await irA("node:n1", a.p);
    expect(a.v.zonas).toEqual(["n1"]);
    await irA("node:n2", a.p);
    expect(a.v.dichos).toEqual([["⚠︎ no encontré esa zona", true]]);
  });
  it("web y video abren la URL normalizada; un fallo del sistema se dice", async () => {
    const a = puertas();
    await irA("ejemplo.com", a.p);
    await irA("video:https://youtu.be/abc", a.p);
    expect(a.v.urls).toEqual(["https://ejemplo.com/", "https://youtu.be/abc"]);
    const b = puertas({ abrirUrl: async () => { throw new Error("No se pudo abrir el navegador"); } });
    await irA("https://a.test", b.p);
    expect(b.v.dichos).toEqual([["⚠︎ No se pudo abrir el navegador", true]]);
  });
  it("otros esquemas con :// no se abren (solo http y https)", async () => {
    const a = puertas();
    await irA("file:///C:/Windows/System32/calc.exe", a.p);
    expect(a.v.urls).toEqual([]);
    expect(a.v.dichos[0][1]).toBe(true);
  });
  it("doc: pide el documento por su puerta sin avisar; lo que no se entiende avisa sin abrir nada", async () => {
    const a = puertas();
    await irA("doc:sop/ventas.md", a.p);
    expect(a.v.docs).toEqual(["sop/ventas.md"]);
    expect(a.v.dichos).toEqual([]);
    await irA("   ", a.p);
    expect(a.v.dichos.map((d) => d[1])).toEqual([true]);
    expect(a.v.paginas.length + a.v.zonas.length + a.v.urls.length).toBe(0);
    expect(a.v.docs).toEqual(["sop/ventas.md"]);
  });
  it("app: pide la app con su vista por su puerta (main.swift:776-799)", async () => {
    const pedidas: [string, string | null][] = [];
    const a = puertas({ abrirApp: async (n, vista) => { pedidas.push([n, vista]); } });
    await irA("app:SFCal?vista=fourDay", a.p);
    await irA("app:sfcal", a.p);
    expect(pedidas).toEqual([["sfcal", "fourDay"], ["sfcal", null]]);
    expect(a.v.dichos).toEqual([]);
  });
});
