import { describe, expect, it } from "vitest";
import type { Elemento } from "../modelo";
import { temaClaro, temaOscuro } from "../tema";
import { idsDe, planDe, type Pieza, type PiezaBoton } from "./plan";

const base = { x: 0, y: 0, width: 100, height: 60, rotation: 0, zIndex: 1, opacity: 1, locked: false, version: 1 };
const parte = (texto: string, estilo = {}) => ({ kind: "title", text: texto, lines: [texto], x: 16, y: 16, width: 68, height: 24, style: { family: "montserrat", weight: 700, size: 20, ...estilo } });
const figura = (id: string, extra: Record<string, unknown> = {}): Elemento => ({ ...base, id, type: "shape", shape: "rect", role: "drawn", text: [parte("Hola")], ...extra }) as Elemento;
const texto = (id: string, extra: Record<string, unknown> = {}): Elemento => ({ ...base, id, type: "text", text: "T", lines: ["T"], style: { family: "montserrat", weight: 500, size: 20 }, align: "center", ...extra }) as Elemento;
const seccion = (id: string): Elemento => ({ ...base, id, type: "frame", title: "S", tint: "morado" }) as Elemento;
const tinta = (id: string, extra: Record<string, unknown> = {}): Elemento => ({ ...base, id, type: "ink", points: [], size: 6, ...extra }) as Elemento;
const conector = (id: string, extra: Record<string, unknown> = {}): Elemento => ({ ...base, id, type: "connector", fromId: "a", toId: "b", points: [], ...extra }) as Elemento;
const imagen = (id: string): Elemento => ({ ...base, id, type: "image", src: "data:," }) as Elemento;

const ids = (sel: Elemento[], t = temaClaro) => idsDe(planDe(sel, t));
const boton = (plan: Pieza[], id: string) => plan.find((p): p is PiezaBoton => p.k === "boton" && p.id === id);

const FINAL = ["enlace", "candado", "mas"];

describe("que botones salen segun lo seleccionado (SPEC 4.3, orden de izquierda a derecha)", () => {
  it("una figura con texto: forma, rol, texto (familia, tamano, negrita, alinear, color, resaltar), contorno, relleno, enlace, candado, mas", () => {
    expect(ids([figura("a")])).toEqual([
      "forma", "rol", "familia", "tamano", "negrita", "alinear", "color-texto", "resaltar", "contorno", "relleno", ...FINAL,
    ]);
  });
  it("una figura VACIA tambien ofrece la tipografia (acabas de crearla y vas a escribir)", () => {
    expect(ids([figura("a", { text: [] })])).toContain("familia");
  });
  it("un bloque de texto: tipografia sin forma, rol, contorno ni relleno", () => {
    expect(ids([texto("t")])).toEqual(["familia", "tamano", "negrita", "alinear", "color-texto", "resaltar", ...FINAL]);
  });
  it("una seccion: tipografia, contorno (sin relleno) y tinte", () => {
    expect(ids([seccion("s")])).toEqual(["familia", "tamano", "negrita", "alinear", "color-texto", "resaltar", "contorno", "tinte", ...FINAL]);
  });
  it("tinta (toda la seleccion): color y los tres grosores", () => {
    expect(ids([tinta("i")])).toEqual(["color-tinta", "grosor-3", "grosor-6", "grosor-12", ...FINAL]);
  });
  it("un conector solo: ruta, clase, punta de inicio, punta de fin, anclaje y etiqueta", () => {
    expect(ids([conector("c")])).toEqual(["ruta", "clase", "punta-ini", "punta-fin", "anclaje", "etiqueta", ...FINAL]);
  });
  it("dos conectores NO ofrecen los controles de conector; una imagen sola solo enlace, candado y mas", () => {
    expect(ids([conector("c"), conector("d")])).toEqual(FINAL);
    expect(ids([imagen("m")])).toEqual(FINAL);
  });
  it("con 2+ elementos aparece el rotulo 'N elementos'", () => {
    const plan = planDe([figura("a"), figura("b"), texto("t")], temaClaro);
    expect(plan[0]).toEqual({ k: "texto", texto: "3 elementos" });
    expect(planDe([figura("a")], temaClaro).some((p) => p.k === "texto")).toBe(false);
  });
  it("figuras + flechas: la forma y el rol se preguntan SOLO sobre las figuras (no dicen Varios)", () => {
    const plan = planDe([figura("a"), figura("b"), conector("c")], temaClaro);
    expect(boton(plan, "rol")?.texto).toBe("A mano");
    expect(boton(plan, "forma")?.icono).toBe("figura:rect");
  });
  it("la chincheta aparece solo si algun elemento esta fijado por la mano (origin.pinned)", () => {
    expect(ids([figura("a")])).not.toContain("chincheta");
    const fijada = figura("b", { origin: { pinned: true } });
    expect(ids([figura("a"), fijada])[0]).toBe("chincheta");
    const chin = boton(planDe([fijada], temaClaro), "chincheta");
    expect(chin?.informativo).toBe(true);
    expect(chin?.globo).toBe("Lo tocó tu mano: el compilador ya no lo manda");
  });
  it("sin seleccion no hay barra", () => {
    expect(planDe([], temaClaro)).toEqual([]);
  });
});

describe("valores mezclados: 'Varios', nunca falsea el valor (BarraContextual.swift:596-612)", () => {
  it("roles distintos -> boton de rol 'Varios' con la muestra punteada; formas distintas -> icono generico", () => {
    const plan = planDe([figura("a", { role: "card" }), figura("b", { role: "risk", shape: "ellipse" })], temaClaro);
    expect(boton(plan, "rol")).toMatchObject({ texto: "Varios", icono: { rol: null }, etiqueta: "Rol: Varios" });
    expect(boton(plan, "forma")?.icono).toBe("figuras");
  });
  it("familias distintas -> 'Varias'; el tamano ensenado es el MAYOR; la negrita no se marca si los pesos difieren a ambos lados de 600", () => {
    const plan = planDe([texto("a", { style: { family: "caveat", weight: 400, size: 18 } }), texto("b", { style: { family: "montserrat", weight: 800, size: 40 } })], temaClaro);
    expect(boton(plan, "familia")?.texto).toBe("Varias");
    expect(plan.find((p) => p.k === "tamano")).toEqual({ k: "tamano", valor: 40 });
    expect(boton(plan, "negrita")?.activo).toBe(false);
  });
  it("negrita activa si el peso >= 600; alineacion: la comun o el centro", () => {
    const plan = planDe([texto("a", { style: { weight: 600 }, align: "right" })], temaClaro);
    expect(boton(plan, "negrita")?.activo).toBe(true);
    expect(boton(plan, "alinear")?.icono).toBe("alinear:right");
    expect(boton(planDe([texto("a", { align: "left" }), texto("b", { align: "right" })], temaClaro), "alinear")?.icono).toBe("alinear:center");
  });
  it("el color elegido tinta el icono; sin elegir muestra el del tema (cambia con el tema)", () => {
    const sin = boton(planDe([figura("a")], temaClaro), "color-texto")?.icono;
    expect(sin).toEqual({ base: "colorTexto", color: temaClaro.cuerpoTexto });
    expect(boton(planDe([figura("a")], temaOscuro), "color-texto")?.icono).toEqual({ base: "colorTexto", color: temaOscuro.cuerpoTexto });
    const con = figura("a", { color: { explicit: true, text: "#e5484d", fill: "#fde8e8" } });
    expect(boton(planDe([con], temaClaro), "color-texto")?.icono).toEqual({ base: "colorTexto", color: "#e5484d" });
    expect(boton(planDe([con], temaClaro), "relleno")?.icono).toEqual({ base: "rellenoIcono", color: "#fde8e8" });
  });
  it("enlace: activo si lo hay, y el globo dice cual", () => {
    const e = boton(planDe([figura("a", { link: "https://x.dev" })], temaClaro), "enlace");
    expect(e).toMatchObject({ activo: true, globo: "Enlace: https://x.dev" });
    expect(boton(planDe([figura("a")], temaClaro), "enlace")).toMatchObject({ activo: false, globo: "Insertar enlace" });
  });
  it("candado: se muestra cerrado si ALGUNO esta bloqueado", () => {
    const b = boton(planDe([figura("a"), figura("b", { locked: true })], temaClaro), "candado");
    expect(b).toMatchObject({ icono: "candado", activo: true, tecla: "Ctrl+Shift+L" });
  });
  it("grosor de tinta: marcado solo el que coincide en toda la seleccion", () => {
    const plan = planDe([tinta("a", { size: 3 }), tinta("b", { size: 3 })], temaClaro);
    expect(boton(plan, "grosor-3")?.activo).toBe(true);
    expect(boton(plan, "grosor-6")?.activo).toBe(false);
    expect(boton(planDe([tinta("a", { size: 3 }), tinta("b", { size: 6 })], temaClaro), "grosor-3")?.activo).toBe(false);
  });
  it("conector: iconos de ruta/clase/puntas segun sus campos; punta de fin sigue arrowEnd si no hay headEnd; anclaje fijo si hay fromPort", () => {
    const plan = planDe([conector("c", { routing: "curva", kind: "agente", headStart: "rombo", arrowEnd: false, fromPort: "e" })], temaClaro);
    expect(boton(plan, "ruta")?.icono).toBe("ruta:curva");
    expect(boton(plan, "clase")?.icono).toBe("clase:agente");
    expect(boton(plan, "punta-ini")?.icono).toBe("punta:rombo:inv");
    expect(boton(plan, "punta-fin")?.icono).toBe("punta:ninguna");
    expect(boton(plan, "anclaje")).toMatchObject({ activo: true, etiqueta: "Anclaje fijo" });
    expect(plan.find((p) => p.k === "campo")).toMatchObject({ marcador: "etiqueta…", valor: "" });
  });
  it("el plan es JSON estable: la misma seleccion da el mismo plan (la barra no se reconstruye sin motivo)", () => {
    const a = JSON.stringify(planDe([figura("a"), texto("t")], temaClaro));
    const b = JSON.stringify(planDe([figura("a"), texto("t")], temaClaro));
    expect(a).toBe(b);
  });
});
