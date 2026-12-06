import { describe, expect, it } from "vitest";
import { crear, el, type Elemento } from "../modelo";
import { juntar, reordenar } from "./orden";
import { aplicar, encajar, parcheQuitar, recorteDe, SesionRecorte, tieneRecorte } from "./recorte";
import {
  agrupar, alternarCandado, aplicarDeltas, borrar, deltasAlinear, deltasDistribuir, desagrupar, ordenarZ, pegarElementos,
} from "./operaciones";
import { expandirSeleccion } from "../seleccion";
import { contenidoDeEvento, elegir, elementosDeTexto, paqueteDeCopia, TIPO_SFMAP } from "./portapapeles";

const caja = (id: string, x: number, y: number, w = 100, h = 60, z = 0): Elemento =>
  ({ id, type: "shape", shape: "rect", x, y, width: w, height: h, rotation: 0, zIndex: z, opacity: 1, locked: false, version: 1, createdAt: 1, updatedAt: 1, text: [] }) as Elemento;
const flecha = (id: string, de: string, a: string, z = -1): Elemento =>
  ({ id, type: "connector", fromId: de, toId: a, points: [], x: 0, y: 0, width: 0, height: 0, rotation: 0, zIndex: z, opacity: 1, locked: false, version: 1, createdAt: 1, updatedAt: 1 }) as Elemento;
const S = (...ids: string[]) => new Set(ids);

describe("orden z (A-11.3)", () => {
  const ids = ["a", "b", "c", "d", "e"];
  it("al frente y al fondo conservan el orden relativo", () => {
    expect(reordenar(ids, S("b", "d"), "alFrente")).toEqual(["a", "c", "e", "b", "d"]);
    expect(reordenar(ids, S("b", "d"), "alFondo")).toEqual(["b", "d", "a", "c", "e"]);
  });
  it("un paso salta al vecino NO seleccionado y la seleccion se mueve junta", () => {
    expect(reordenar(ids, S("b", "c"), "adelante")).toEqual(["a", "d", "b", "c", "e"]);
    expect(reordenar(ids, S("c", "d"), "atras")).toEqual(["a", "c", "d", "b", "e"]);
  });
  it("devuelve null si no cambia nada (no gasta paso)", () => {
    expect(reordenar(ids, S("e"), "adelante")).toBeNull();
    expect(reordenar(ids, S("a"), "atras")).toBeNull();
    expect(reordenar(ids, S("d", "e"), "alFrente")).toBeNull();
    expect(reordenar(ids, new Set(), "alFrente")).toBeNull();
    expect(reordenar(ids, new Set(ids), "alFrente")).toBeNull();
  });
  it("juntar pone el grupo en el sitio del miembro mas alto (A-11.4)", () => {
    expect(juntar(["a", "x", "b", "y", "c"], S("a", "c"))).toEqual(["x", "b", "y", "a", "c"]);
    expect(juntar(["a", "x", "b", "c"], S("a", "b"))).toEqual(["x", "a", "b", "c"]);
    expect(juntar(["a", "b", "c"], S("a", "b"))).toBeNull();
  });
  it("ordenarZ reescribe z como enteros consecutivos y etiqueta el paso", () => {
    const els = [caja("a", 0, 0, 10, 10, 5), caja("b", 0, 0, 10, 10, 9), caja("c", 0, 0, 10, 10, 2)];
    const r = ordenarZ(els, S("c"), "alFrente");
    expect(r?.etiqueta).toBe("traer al frente");
    expect(r?.els.map((e) => [el.id(e), el.z(e)])).toEqual([["a", 0], ["b", 1], ["c", 2]]);
    expect(ordenarZ(r!.els, S("c"), "adelante")).toBeNull();
  });
});

describe("recorte (A-11.1, A-11.2)", () => {
  const img = { ...caja("i", 100, 100, 200, 100), type: "image" } as Elemento;
  it("minimo 12 y acotado a la caja", () => {
    expect(encajar({ x: 0, y: 0, width: 11, height: 50 }, { x: 0, y: 0, width: 100, height: 100 })).toBeNull();
    expect(encajar({ x: -50, y: -50, width: 100, height: 100 }, { x: 0, y: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 0, width: 50, height: 50 });
  });
  it("aplicar: fracciones y la caja nueva ES la seleccion", () => {
    const r = aplicar(img, { x: 150, y: 120, width: 100, height: 50 })!;
    expect(r.caja).toEqual({ x: 150, y: 120, width: 100, height: 50 });
    expect(r.crop).toEqual({ x: 0.25, y: 0.2, width: 0.5, height: 0.5 });
  });
  it("recortar lo recortado compone fracciones", () => {
    const r1 = aplicar(img, { x: 150, y: 120, width: 100, height: 50 })!;
    const e1 = { ...img, crop: { x: r1.crop.x, y: r1.crop.y, w: r1.crop.width, h: r1.crop.height }, x: 150, y: 120, width: 100, height: 50 } as Elemento;
    expect(tieneRecorte(e1)).toBe(true);
    const r2 = aplicar(e1, { x: 150, y: 120, width: 50, height: 25 })!;
    expect(r2.crop.x).toBeCloseTo(0.25); expect(r2.crop.y).toBeCloseTo(0.2);
    expect(r2.crop.width).toBeCloseTo(0.25); expect(r2.crop.height).toBeCloseTo(0.25);
    expect(recorteDe(img)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
  it("quitar restaura el tamano conservando la esquina", () => {
    const e1 = { ...img, crop: { x: 0.25, y: 0.2, w: 0.5, h: 0.5 }, x: 150, y: 120, width: 100, height: 50 } as Elemento;
    expect(parcheQuitar(e1)).toEqual({ crop: undefined, width: 200, height: 100 });
  });
  it("sesion: empieza entera, un clic seco no recorta, un arrastre si", () => {
    const s = new SesionRecorte("i", { x: 100, y: 100, width: 200, height: 100 });
    expect(s.recorta).toBe(false);
    s.empezar({ x: 120, y: 120 }); s.mover({ x: 123, y: 123 }); s.soltar();
    expect(s.recorta).toBe(false);
    s.empezar({ x: 120, y: 120 }); s.mover({ x: 400, y: 400 }); s.soltar();
    expect(s.seleccion).toEqual({ x: 120, y: 120, width: 180, height: 80 });
    expect(s.recorta).toBe(true);
  });
});

describe("operaciones", () => {
  it("borrar quita los conectores huerfanos y respeta el candado", () => {
    const b = { ...caja("b", 300, 0), locked: true } as Elemento;
    const els = [caja("a", 0, 0), b, caja("c", 600, 0), flecha("f1", "a", "c"), flecha("f2", "b", "c")];
    const r = borrar(els, S("a", "b"));
    expect(r.map(el.id)).toEqual(["b", "c", "f2"]);
  });
  it("agrupar mete groupId, junta z; desagrupar lo quita; expandirSeleccion sube al grupo", () => {
    const els = [caja("a", 0, 0, 10, 10, 1), caja("x", 0, 0, 10, 10, 2), caja("b", 0, 0, 10, 10, 3), caja("c", 0, 0, 10, 10, 4)];
    const g = agrupar(els, S("a", "b"));
    const gid = g.find((e) => el.id(e) === "a")!.groupId;
    expect(typeof gid).toBe("string");
    expect(g.find((e) => el.id(e) === "b")!.groupId).toBe(gid);
    expect(g.find((e) => el.id(e) === "c")!.groupId).toBeUndefined();
    const z = (id: string) => el.z(g.find((e) => el.id(e) === id)!);
    expect(z("x")).toBeLessThan(z("a")); expect(z("a")).toBeLessThan(z("b"));
    expect([...expandirSeleccion(g, ["a"])].sort()).toEqual(["a", "b"]);
    expect(desagrupar(g, S("a")).every((e) => e.groupId === undefined)).toBe(true);
    expect(agrupar(els, S("a"))).toEqual(els);
  });
  it("candado: bloquea si ninguno lo esta, desbloquea si alguno lo esta", () => {
    const els = [caja("a", 0, 0), caja("b", 0, 0)];
    const r1 = alternarCandado(els, S("a", "b"))!;
    expect(r1.etiqueta).toBe("bloquear"); expect(r1.els.every(el.bloqueado)).toBe(true);
    expect(alternarCandado(r1.els, S("a", "b"))!.etiqueta).toBe("desbloquear");
  });
  it("alinear: exige 2; izquierda y centro-h", () => {
    const els = [caja("a", 10, 0, 100), caja("b", 50, 100, 40)];
    expect(deltasAlinear(els, S("a"), "izquierda")).toBeNull();
    expect(deltasAlinear(els, S("a", "b"), "izquierda")!.get("b")).toEqual({ dx: -40, dy: 0 });
    const c = aplicarDeltas(els, deltasAlinear(els, S("a", "b"), "centro-h"));
    expect(el.x(c[1]) + el.ancho(c[1]) / 2).toBeCloseTo(el.x(c[0]) + el.ancho(c[0]) / 2);
  });
  it("distribuir: exige 3 y deja el MISMO hueco", () => {
    const els = [caja("a", 0, 0, 100), caja("b", 120, 0, 20), caja("c", 400, 0, 60)];
    expect(deltasDistribuir(els, S("a", "b"), true)).toBeNull();
    const r = aplicarDeltas(els, deltasDistribuir(els, S("a", "b", "c"), true));
    const x = (i: number) => el.x(r[i]), w = (i: number) => el.ancho(r[i]);
    expect(x(1) - (x(0) + w(0))).toBeCloseTo(x(2) - (x(1) + w(1)));
    expect(x(0)).toBe(0); expect(x(2) + w(2)).toBe(460);
  });
  it("aplicarDeltas no mueve lo bloqueado", () => {
    const els = [caja("a", 0, 0), { ...caja("b", 50, 0), locked: true } as Elemento];
    const r = aplicarDeltas(els, deltasAlinear(els, S("a", "b"), "derecha"));
    expect(el.x(r[1])).toBe(50);
  });
  it("pegar: ids nuevos, el centro cae en el destino, conectores solo si estan ambos extremos", () => {
    const base = [caja("zz", 0, 0, 10, 10, 7)];
    const copiados = [caja("a", 0, 0, 100, 60), caja("b", 200, 0, 100, 60), flecha("f1", "a", "b"), flecha("f2", "b", "fuera")];
    const r = pegarElementos(base, copiados, { x: 1000, y: 500 });
    expect(r.nuevos).toHaveLength(3);
    const nuevos = r.els.filter((e) => r.nuevos.includes(el.id(e)));
    const [a, b, f] = nuevos;
    expect((el.x(a) + el.x(b) + el.ancho(b)) / 2).toBeCloseTo(1000);
    expect(el.y(a) + el.alto(a) / 2).toBeCloseTo(500);
    expect(el.desdeId(f)).toBe(el.id(a)); expect(el.hastaId(f)).toBe(el.id(b));
    expect(nuevos.every((e) => !["a", "b", "f1", "f2"].includes(el.id(e)))).toBe(true);
    expect(el.z(a)).toBeGreaterThan(7);
  });
});

describe("portapapeles (A-10.8)", () => {
  it("copiar un text/code unico deja ademas el texto plano; el resto solo JSON", () => {
    const t = { ...caja("t", 0, 0), type: "text", text: "hola" } as Elemento;
    const c = { ...caja("c", 0, 0), type: "code", code: "x=1" } as Elemento;
    expect(paqueteDeCopia([t])!.plano).toBe("hola");
    expect(paqueteDeCopia([c])!.plano).toBe("x=1");
    expect(paqueteDeCopia([caja("a", 0, 0)])!.plano).toBeNull();
    expect(paqueteDeCopia([t, c])!.plano).toBeNull();
    expect(paqueteDeCopia([])).toBeNull();
    expect(JSON.parse(paqueteDeCopia([t])!.json)).toMatchObject({ sfmap: 1, elements: [{ id: "t" }] });
  });
  it("elementosDeTexto: solo el JSON propio; el texto plano es null; descarta lo que no es elemento", () => {
    expect(elementosDeTexto("hola mundo")).toBeNull();
    expect(elementosDeTexto('{"otra":1}')).toBeNull();
    expect(elementosDeTexto('{"sfmap":1,"elements":[{"id":"a","type":"shape"},{"x":1},3]}')).toHaveLength(1);
    expect(crear.nuevoId("shape")).toMatch(/^shape-/);
  });
});

describe("pegar desde el evento paste (A-10.9)", () => {
  const png = { type: "image/png", name: "captura.png" } as unknown as File;
  const dt = (datos: Record<string, string>, archivos: File[] = []) => ({
    items: archivos.map((f) => ({ kind: "file", type: f.type, getAsFile: () => f })),
    files: archivos,
    getData: (t: string) => datos[t] ?? "",
  }) as unknown as DataTransfer;
  const json = JSON.stringify({ sfmap: 1, elements: [{ id: "a", type: "shape" }] });

  it("1) imagen: gana aunque el portapapeles traiga tambien una cadena (la ruta de una captura)", () => {
    const e = elegir(contenidoDeEvento(dt({ "text/plain": "C:/captura.png", [TIPO_SFMAP]: json }, [png])));
    expect(e).toMatchObject({ tipo: "imagen", imagen: png });
  });
  it("1) imagen: tambien si solo viene en files", () => {
    const d = { items: [], files: [png], getData: () => "" } as unknown as DataTransfer;
    expect(elegir(contenidoDeEvento(d))?.tipo).toBe("imagen");
  });
  it("2) sfmap: el tipo propio va antes que el texto plano; sin tipo propio, el JSON en text/plain", () => {
    const propio = elegir(contenidoDeEvento(dt({ "text/plain": "prompt", [TIPO_SFMAP]: json })));
    expect(propio).toMatchObject({ tipo: "sfmap", elementos: [{ id: "a" }] });
    const enTexto = elegir(contenidoDeEvento(dt({ "text/plain": json })));
    expect(enTexto).toMatchObject({ tipo: "sfmap", elementos: [{ id: "a" }] });
  });
  it("3) texto plano; vacio no pega nada", () => {
    expect(elegir(contenidoDeEvento(dt({ "text/plain": "hola" })))).toEqual({ tipo: "texto", texto: "hola" });
    expect(elegir(contenidoDeEvento(dt({})))).toBeNull();
    expect(elegir(contenidoDeEvento(null))).toBeNull();
  });
});
