import { describe, expect, it } from "vitest";
import { el, type Elemento } from "../modelo";
import {
  agrupar, aplicarParche, aplicarTipografia, apilar, borrar, desagrupar, duplicar, fijarAnclaje, juntar, ponerColor, ponerTrazo,
  reordenar, remaquetar,
} from "./acciones";
import { crearMedidor } from "./medidor";

const m = crearMedidor({ ancho: (t, e) => [...t].length * e.size * 0.6, altoNatural: (e) => e.size * 1.2 });
const base = { x: 0, y: 0, width: 200, height: 100, rotation: 0, zIndex: 1, opacity: 1, locked: false, version: 1, createdAt: 1, updatedAt: 1 };
const parte = (texto: string, estilo = {}, extra = {}) => ({
  kind: "title", text: texto, lines: [texto], x: 16, y: 40, width: 168, height: 24, style: { family: "montserrat", weight: 700, size: 20, ...estilo }, ...extra,
});
const figura = (id: string, extra: Record<string, unknown> = {}): Elemento => ({ ...base, id, type: "shape", shape: "rect", role: "card", text: [parte("Hola")], ...extra }) as Elemento;
const texto = (id: string, extra: Record<string, unknown> = {}): Elemento =>
  ({ ...base, id, type: "text", text: "Una frase de prueba", lines: ["Una frase de prueba"], height: 24, style: { family: "montserrat", weight: 500, size: 20 }, align: "left", ...extra }) as Elemento;
const conector = (id: string, de: string, a: string, extra: Record<string, unknown> = {}): Elemento =>
  ({ ...base, id, type: "connector", fromId: de, toId: a, points: [{ x: 100, y: 50 }, { x: 300, y: 50 }], width: 0, height: 0, zIndex: -1, ...extra }) as Elemento;
const porId = (els: readonly Elemento[], id: string) => els.find((e) => el.id(e) === id)!;
const S = (...ids: string[]) => new Set(ids);

describe("tipografia: el TAMANO ESCALA, no aplana (Edicion.swift:318-362)", () => {
  it("negrita cambia el peso de todas las partes y deja el resto", () => {
    const e = aplicarTipografia(figura("a", { text: [parte("T", { weight: 400 }), parte("p", { weight: 300, size: 14 }, { kind: "item" })] }), { peso: 700 }, m);
    expect((e.text as { style: { weight: number } }[]).map((p) => p.style.weight)).toEqual([700, 700]);
  });
  it("tamano objetivo = el del renglon MAS GRANDE; los demas escalan con el mismo factor y no bajan de 6", () => {
    const e = aplicarTipografia(
      figura("a", { width: 600, height: 300, text: [parte("Titulo", { size: 24 }), parte("pie", { size: 12 }, { kind: "item" })] }), { tamano: 48 }, m);
    const tam = (e.text as { style: { size: number } }[]).map((p) => p.style.size);
    expect(tam).toEqual([48, 24]);
    const chico = aplicarTipografia(figura("a", { text: [parte("T", { size: 20 }), parte("p", { size: 7 }, { kind: "item" })] }), { tamano: 10 }, m);
    expect((chico.text as { style: { size: number } }[])[1].style.size).toBe(6);
  });
  it("familia, cursiva y subrayado: la cursiva en false BORRA la clave (convenio de ausencia)", () => {
    const e = aplicarTipografia(texto("t", { style: { family: "montserrat", weight: 500, size: 20, italic: true } }), { cursiva: false, subrayado: true, familia: "caveat" }, m);
    expect(e.style).toEqual({ family: "caveat", weight: 500, size: 20, underline: true });
  });
  it("alineacion de una FIGURA vive en el elemento (textAlign); la de un texto libre en `align`", () => {
    expect(aplicarTipografia(figura("a"), { alineacion: "right" }, m).textAlign).toBe("right");
    expect(aplicarTipografia(texto("t"), { alineacion: "right" }, m).align).toBe("right");
  });
  it("un texto libre se RE-CORTA al cambiar el tamano: las lineas y el alto siguen al medidor", () => {
    const e = aplicarTipografia(texto("t", { width: 200, text: "uno dos tres cuatro", lines: ["uno dos tres cuatro"] }), { tamano: 40 }, m);
    expect((e.lines as string[]).length).toBeGreaterThan(1);
    expect(e.height).toBe(Math.ceil((e.lines as string[]).length * 40 * 1.2));
  });
  it("figura de un solo rotulo: el ajuste decide el TAMANO que cabe, jamas la familia ni el peso", () => {
    const e = aplicarTipografia(figura("a", { width: 100, height: 60, text: [parte("Palabra larga de prueba", { family: "caveat", weight: 500, size: 20 })] }), { tamano: 60 }, m);
    const p = (e.text as { style: { family: string; weight: number; size: number }; lines: string[] }[])[0];
    expect(p.style.family).toBe("caveat");
    expect(p.style.weight).toBe(500);
    expect(p.style.size).toBeLessThan(60);
    expect(p.style.size).toBeGreaterThanOrEqual(11);
  });
  it("sin texto y sin alineacion no hay cambio (no gasta un paso de deshacer)", () => {
    const e = figura("a", { text: [] });
    expect(aplicarTipografia(e, { peso: 700 }, m)).toBe(e);
    expect(aplicarTipografia({ ...e, type: "image" } as Elemento, { peso: 700 }, m)).toEqual({ ...e, type: "image" });
  });
});

describe("remaquetar una tarjeta conserva la clase de cada parte (Edicion.swift:213-290)", () => {
  it("title/item se apilan, el chip va abajo a la derecha y el pie cuelga bajo la tarjeta", () => {
    const e = figura("a", {
      width: 300, height: 200,
      text: [
        parte("Titulo", { size: 20 }), parte("Item uno", { size: 14, weight: 500 }, { kind: "item" }),
        { kind: "chip", text: "OK", lines: ["OK"], x: 0, y: 0, width: 10, height: 10, style: { family: "montserrat", weight: 600, size: 11 } },
        { kind: "caption", text: "pie de la tarjeta", lines: ["pie de la tarjeta"], x: 0, y: 0, width: 10, height: 10, style: { family: "montserrat", weight: 400, size: 12 } },
      ],
    });
    const r = remaquetar(e, m);
    const ps = r.text as { kind: string; x: number; y: number; width: number; height: number }[];
    expect(ps.map((p) => p.kind)).toEqual(["title", "item", "chip", "caption"]);
    expect(ps[0]).toMatchObject({ x: 16, y: 16, width: 268 });
    expect(ps[1].y).toBe(16 + ps[0].height + 8);
    expect(ps[2].x).toBe(300 - 16 - ps[2].width);
    expect(ps[2].y).toBe(200 - 16 - ps[2].height);
    expect(ps[3]).toMatchObject({ x: 0, y: 210, width: 300 });
  });
});

describe("parche, color y trazo", () => {
  const els = [figura("a"), figura("b"), conector("c", "a", "b")];
  it("el parche se acota con `solo`: pintar figuras y flechas no mete `color` en los conectores", () => {
    const out = ponerColor(els, S("a", "b"), { fill: "#fde8e8" });
    expect(porId(out, "a").color).toEqual({ fill: "#fde8e8", explicit: true });
    expect(porId(out, "c").color).toBeUndefined();
    const solo = aplicarParche(els, S("a", "b", "c"), { kind: "agente" }, (e) => el.tipo(e) === "connector", m);
    expect(porId(solo, "c").kind).toBe("agente");
    expect(porId(solo, "a").kind).toBeUndefined();
  });
  it("color por campo: elegir el relleno no borra el contorno; `null` devuelve ese campo al rol y, sin campos, borra `color`", () => {
    let out = ponerColor(els, S("a"), { stroke: "#e5484d" });
    out = ponerColor(out, S("a"), { fill: "#fde8e8" });
    expect(porId(out, "a").color).toEqual({ stroke: "#e5484d", fill: "#fde8e8", explicit: true });
    out = ponerColor(out, S("a"), { fill: null });
    expect(porId(out, "a").color).toEqual({ stroke: "#e5484d", explicit: true });
    out = ponerColor(out, S("a"), { stroke: null });
    expect(porId(out, "a").color).toBeUndefined();
  });
  it("la tinta NO recibe el objeto de color (su `color` es una cadena)", () => {
    const tinta = { ...base, id: "i", type: "ink", points: [], size: 4, color: "#101014" } as Elemento;
    expect(ponerColor([tinta], S("i"), { text: "#fff" })[0].color).toBe("#101014");
    const rep = aplicarParche([tinta], S("i"), { color: "#e5484d" }, (e) => el.tipo(e) === "ink", m);
    expect(rep[0].color).toBe("#e5484d");
    expect(aplicarParche(rep, S("i"), { color: undefined }, undefined, m)[0].color).toBeUndefined();
  });
  it("trazo se compone campo por campo y marca explicit", () => {
    let out = ponerTrazo(els, S("a"), { style: "dashed" });
    out = ponerTrazo(out, S("a"), { width: 4, radius: 20 });
    expect(porId(out, "a").trazo).toEqual({ style: "dashed", width: 4, radius: 20, explicit: true });
  });
  it("cambiar la forma o el rol RE-MAQUETA el texto; cambiar la ruta suelta los codos y re-rutea", () => {
    const a = figura("a", { width: 200, height: 100 });
    const out = aplicarParche([a], S("a"), { shape: "ellipse" }, undefined, m);
    expect(out[0].shape).toBe("ellipse");
    expect((out[0].text as { y: number }[])[0].y).toBeGreaterThan(0);
    const cn = conector("c", "a", "b", { routing: "ortogonal", waypoints: [{ x: 5, y: 5 }] });
    const sin = aplicarParche([figura("a"), figura("b", { x: 400 }), cn], S("c"), { routing: "recta", waypoints: undefined }, undefined, m);
    const nuevo = porId(sin, "c");
    expect(nuevo.routing).toBe("recta");
    expect(nuevo.waypoints).toBeUndefined();
    expect((nuevo.points as unknown[]).length).toBeGreaterThanOrEqual(2);
  });
  it("anclaje: fijar guarda los lados por donde pasa AHORA; soltar borra fromPort y toPort", () => {
    const g = [figura("a", { x: 0 }), figura("b", { x: 400 }), conector("c", "a", "b", { points: [{ x: 200, y: 50 }, { x: 400, y: 50 }] })];
    const fijo = fijarAnclaje(g, S("c"), true);
    expect(porId(fijo, "c").fromPort).toBe("e");
    expect(porId(fijo, "c").toPort).toBe("w");
    const libre = fijarAnclaje(fijo, S("c"), false);
    expect(porId(libre, "c").fromPort).toBeUndefined();
    expect(porId(libre, "c").toPort).toBeUndefined();
  });
});

describe("apilado (Orden.swift)", () => {
  const ids = ["a", "b", "c", "d", "e"];
  it("al frente / al fondo conservan el orden relativo de lo seleccionado", () => {
    expect(reordenar(ids, S("b", "d"), "alFrente")).toEqual(["a", "c", "e", "b", "d"]);
    expect(reordenar(ids, S("b", "d"), "alFondo")).toEqual(["b", "d", "a", "c", "e"]);
  });
  it("un paso salta al vecino NO seleccionado; dos pegadas se mueven JUNTAS", () => {
    expect(reordenar(ids, S("b"), "adelante")).toEqual(["a", "c", "b", "d", "e"]);
    expect(reordenar(ids, S("b", "c"), "adelante")).toEqual(["a", "d", "b", "c", "e"]);
    expect(reordenar(ids, S("c", "d"), "atras")).toEqual(["a", "c", "d", "b", "e"]);
  });
  it("lo que no cambia nada devuelve null (no gasta historia)", () => {
    expect(reordenar(ids, S("e"), "adelante")).toBeNull();
    expect(reordenar(ids, S("e"), "alFrente")).toBeNull();
    expect(reordenar(ids, S("a"), "atras")).toBeNull();
    expect(reordenar(ids, new Set(ids), "alFrente")).toBeNull();
    expect(reordenar(ids, S(), "alFrente")).toBeNull();
  });
  it("apilar ordena POR Z (no por el orden del array) y reescribe z como enteros consecutivos", () => {
    const els = [figura("a", { zIndex: 5 }), figura("b", { zIndex: 1 }), figura("c", { zIndex: 3 })];
    const out = apilar(els, S("b"), "alFrente");
    expect(Object.fromEntries(out.map((e) => [el.id(e), el.z(e)]))).toEqual({ b: 2, c: 0, a: 1 });
    expect(apilar(els, S("a"), "adelante")).toEqual(els);
  });
  it("juntar sube los agrupados al sitio del miembro mas alto, sin traer el grupo al frente", () => {
    expect(juntar(["a", "x", "b", "y", "c"], S("a", "c"))).toEqual(["x", "b", "y", "a", "c"].length ? ["x", "b", "y", "a", "c"] : []);
    expect(juntar(["a", "b", "x"], S("a", "b"))).toBeNull();
  });
});

describe("borrar, duplicar, agrupar", () => {
  it("borrar respeta el candado y se lleva los conectores huerfanos", () => {
    const els = [figura("a"), figura("b", { locked: true }), figura("c"), conector("k", "a", "c"), conector("k2", "b", "c")];
    const out = borrar(els, S("a", "b"));
    expect(out.map(el.id).sort()).toEqual(["b", "c", "k2"]);
  });
  it("duplicar desplaza 24, apunta los conectores INTERNOS a las copias y descarta los que salen de la seleccion", () => {
    const els = [figura("a"), figura("b", { x: 400 }), figura("z", { x: 900 }), conector("k", "a", "b"), conector("fuera", "a", "z")];
    const r = duplicar(els, S("a", "b", "k", "fuera"));
    expect(r.nuevos).toHaveLength(3);
    const copiaA = r.els.find((e) => r.nuevos.includes(el.id(e)) && el.tipo(e) === "shape" && el.x(e) === 24)!;
    expect(el.y(copiaA)).toBe(24);
    const copiaK = r.els.find((e) => r.nuevos.includes(el.id(e)) && el.tipo(e) === "connector")!;
    expect(r.nuevos).toContain(el.desdeId(copiaK));
    expect(r.nuevos).toContain(el.hastaId(copiaK));
    expect(el.id(copiaK)).not.toBe("k");
    expect(Math.min(...r.nuevos.map((id) => el.z(porId(r.els, id))))).toBeGreaterThan(Math.max(...els.map(el.z)));
  });
  it("agrupar mete a todos en UN grupo nuevo (mudando los que ya estaban en otro); desagrupar lo quita de todo el grupo", () => {
    const els = [figura("a", { groupId: "g0" }), figura("b", { groupId: "g0" }), figura("c"), figura("d")];
    const g = agrupar(els, S("a", "c", "d"));
    const gid = porId(g, "a").groupId;
    expect(gid).toBeDefined();
    expect(gid).not.toBe("g0");
    expect(porId(g, "c").groupId).toBe(gid);
    expect(porId(g, "b").groupId).toBe("g0");
    const d = desagrupar(g, S("c"));
    expect(["a", "c", "d"].map((id) => porId(d, id).groupId)).toEqual([undefined, undefined, undefined]);
    expect(porId(d, "b").groupId).toBe("g0");
    expect(agrupar(els, S("a"))).toEqual(els);
  });
});
