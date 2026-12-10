import { describe, expect, it } from "vitest";
import { aplicarTipografia, paletas, ponerColor, ponerTrazo } from "../barra-contextual";
import { editable, escribir, remaquetar, textoEditable, type MedidorTexto } from "../editor-texto/texto";
import { crear, type Documento, type Elemento, type Medidor } from "../modelo";
import { ApiPuente, type Ctx, type PaginaLeida, type Ventana } from "./api";
import { colorDe } from "./estilo";
import { fabricar } from "./fabricar";
import { validar } from "./validar";

const medidor: Medidor = {
  cortar: (t, e) => ({ lineas: [t], ancho: t.length * e.size * 0.5, alto: e.size * 1.2 }),
  ajustar: (t, e) => ({ lineas: [t], alto: e.size * 1.2, tamano: e.size }),
  medir: (t, e) => t.length * e.size * 0.5,
};
const med: MedidorTexto = { ...medidor, altoNatural: (e) => e.size * 1.2 };
const ejecutar: Ctx = { cliente: "mcp", fase: "ejecutar", clave: "K", semilla: "ffffffffff" + "0".repeat(54) };
const validarCtx: Ctx = { cliente: "mcp", fase: "validar" };
const color = (nombre: string, lista: readonly paletas.Muestra[]) => lista.find((m) => m.id === nombre)!.color;

function ventana(abierto?: string) {
  const els: Elemento[] = [
    { id: "rect-1", type: "shape", shape: "rect", role: "drawn", x: 0, y: 0, width: 180, height: 120, zIndex: 1, text: [] } as Elemento,
    { id: "text-1", type: "text", x: 300, y: 0, width: 100, height: 24, zIndex: 2, text: "Hola", lines: ["Hola"], style: { family: "montserrat", weight: 500, size: 20 } } as Elemento,
    { id: "conn-1", type: "connector", fromId: "rect-1", toId: "text-1", x: 0, y: 0, width: 0, height: 0, zIndex: -1, points: [] } as Elemento,
  ];
  const pagina: PaginaLeida = { id: "p", nombre: "P", version: 1, documento: { schemaVersion: 4, elements: els } as Documento };
  const estado = { reemplazos: 0, guardados: 0 };
  const v = {
    arrancado: () => true, esperarArranque: async () => true, modo: () => "local",
    rutas: async () => ({ aislada: true, soloLectura: false }),
    abierta: () => (abierto ? { id: "p", nombre: "P", version: pagina.version, sucio: false } : null),
    elementos: () => pagina.documento.elements as Elemento[],
    seleccion: () => new Set<string>(), ocupacion: () => null,
    listar: async () => ({ paginas: [{ id: "p", nombre: "P", carpeta: null }], carpetas: [] }),
    leerPagina: async () => structuredClone(pagina),
    guardarPagina: async (_id: string, _v: number, doc: Documento) => { estado.guardados++; pagina.documento = doc; return ++pagina.version; },
    falloDe: () => ({ tipo: "otro", aviso: "" }),
    simular: () => ({ camara: { x: 0, y: 0, zoom: 1 }, seleccion: [] }), abrirEnVentana: async () => true, aplicarVista: () => undefined,
    camara: () => ({ x: 0, y: 0, zoom: 1 }), pasoActual: () => estado.reemplazos, descartarPaso: () => false,
    agregarEnVentana: (n: Elemento[]) => { (pagina.documento.elements as Elemento[]).push(...n); },
    quitarEnVentana: () => undefined,
    reemplazarEnVentana: (n: Elemento[]) => {
      estado.reemplazos++;
      const lista = pagina.documento.elements as Elemento[];
      for (const x of n) { const i = lista.findIndex((e) => e.id === x.id); if (i >= 0) lista[i] = x; }
    },
    escritor: { escribir: (e: Elemento, t: string) => escribir(e, t, med), remaquetar: (e: Elemento) => remaquetar(e, med), textoDe: textoEditable, admiteTexto: editable, medidorEstilo: med },
    guardarVentana: async () => null, recargarTrasChoque: async () => undefined, zSiguiente: () => 5, medidor, dormir: async () => undefined,
  } as unknown as Ventana;
  return { v, pagina, estado };
}

describe("estilo en el esquema", () => {
  it("sfmap_crear y sfmap_cambiar aceptan estilo; un campo de estilo que no existe es PARAMETRO_DESCONOCIDO", () => {
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "figura", forma: "rect", centro: { x: 0, y: 0 }, estilo: { relleno: "azul", linea: "discontinuo", grosor: 4 } }] })).toBeNull();
    expect(validar("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a", estilo: { tamano: 48, negrita: true } }] })).toBeNull();
    const e = validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 }, estilo: { color: "rojo" } }] });
    expect(e?.codigo).toBe("PARAMETRO_DESCONOCIDO");
    expect(e?.detalles).toMatchObject({ campo: "elementos[0].estilo.color" });
  });

  it("los rangos de la mano: tamaño 6 a 400, opacidad 0,05 a 1, línea con nombre en español", () => {
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "texto", texto: "a", centro: { x: 0, y: 0 }, estilo: { tamano: 401 } }] })?.detalles).toMatchObject({ campo: "elementos[0].estilo.tamano" });
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 }, estilo: { opacidad: 0 } }] })?.detalles).toMatchObject({ campo: "elementos[0].estilo.opacidad" });
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 }, estilo: { linea: "dashed" } }] })?.detalles).toMatchObject({ campo: "elementos[0].estilo.linea" });
  });

  it("lo que el tipo no admite, un color desconocido o un peso de otra familia es PARAMETRO_INVALIDO con lo válido", async () => {
    const api = new ApiPuente(ventana().v);
    const r1 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "texto", texto: "a", centro: { x: 0, y: 0 }, estilo: { relleno: "azul" } }] }, validarCtx) as { error: { codigo: string; detalles: { campo: string }; que_hacer: string } };
    expect(r1.error.codigo).toBe("PARAMETRO_INVALIDO");
    expect(r1.error.detalles.campo).toBe("elementos[0].estilo.relleno");
    expect(r1.error.que_hacer).toContain("color_texto");
    const r2 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "figura", forma: "rect", centro: { x: 0, y: 0 }, estilo: { relleno: "fucsia" } }] }, validarCtx) as { error: { que_hacer: string } };
    expect(r2.error.que_hacer).toContain("#rrggbb");
    expect(r2.error.que_hacer).toContain("turquesa");
    const r3 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "texto", texto: "a", centro: { x: 0, y: 0 }, estilo: { familia: "caveat", peso: 900 } }] }, validarCtx) as { error: { detalles: { campo: string } } };
    expect(r3.error.detalles.campo).toBe("elementos[0].estilo.peso");
    const r4 = await api.atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "texto", texto: "a", centro: { x: 0, y: 0 }, estilo: { peso: 700, negrita: true } }] }, validarCtx) as { error: { detalles: { campo: string } } };
    expect(r4.error.detalles.campo).toBe("elementos[0].estilo.negrita");
  });

  it("los colores salen de las paletas de la mano: relleno aclarado, borde pleno, resaltado translúcido, tema = null", () => {
    expect(colorDe("azul", "relleno")).toBe(color("azul", paletas.RELLENOS));
    expect(colorDe("azul", "trazo")).toBe(color("azul", paletas.TRAZOS));
    expect(colorDe("morado", "trazo")).toBe("#8C27F1");
    expect(colorDe("amarillo", "resaltado")).toBe(color("amarillo", paletas.RESALTADOS));
    expect(colorDe("#FF0000", "resaltado")).toBe("rgba(255,0,0,0.55)");
    expect(colorDe("#3A6FF0", "trazo")).toBe("#3a6ff0");
    expect(colorDe("tema", "relleno")).toBeNull();
    expect(colorDe("fucsia", "trazo")).toBeUndefined();
  });
});

describe("estilo aplicado con las mismas acciones de la mano", () => {
  it("una figura con relleno, borde y línea queda igual que si la barra le pusiera esos valores", () => {
    const [f] = fabricar([{ tipo: "figura", forma: "rect", centro: { x: 0, y: 0 }, texto: "Hola", estilo: { relleno: "azul", borde: "indigo", linea: "discontinuo", grosor: 4 } }], ["rect-a"], 1, medidor, (x) => x, 1000, med);
    const base = crear.figura("rect", { x: -90, y: -60, width: 180, height: 120 }, 1, "Hola", "drawn", medidor, { ahora: 1000 });
    const ids = new Set([String(base.id)]);
    let mano = ponerColor([base], ids, { fill: color("azul", paletas.RELLENOS), stroke: color("indigo", paletas.TRAZOS) })[0];
    mano = ponerTrazo([mano], ids, { style: "dashed", width: 4 })[0];
    expect({ ...f, id: 0, updatedAt: 0 }).toEqual({ ...mano, id: 0, updatedAt: 0 });
  });

  it("un titular grande y en negrita re-maqueta con el medidor y se ajusta a la letra nueva", () => {
    const [t] = fabricar([{ tipo: "texto", texto: "Plan 2027", centro: { x: 0, y: 0 }, estilo: { tamano: 64, negrita: true, color_texto: "morado" } }], ["text-a"], 1, medidor, (x) => x, 1000, med);
    expect(t.style).toMatchObject({ size: 64, weight: 700 });
    expect(t.color).toEqual({ explicit: true, text: "#8C27F1" });
    expect(t.width).toBe(Math.ceil(9 * 64 * 0.5));
    expect(t.height).toBe(Math.ceil(64 * 1.2));
    expect(t.x).toBe(-Number(t.width) / 2);
    const base = crear.textoLibre({ x: 0, y: 0 }, 1, "Plan 2027", medidor, undefined, { ahora: 1000 });
    expect(aplicarTipografia(base, { peso: 700, tamano: 64 }, med).style).toEqual(t.style);
  });

  it("sin estilo, lo que se crea es idéntico a lo de antes", () => {
    const pedidos = [{ tipo: "nota" as const, centro: { x: 0, y: 0 }, texto: "x" }, { tipo: "texto" as const, texto: "y", centro: { x: 5, y: 5 } }];
    expect(fabricar(pedidos, ["a", "b"], 1, medidor, (x) => x, 1000, med)).toEqual(fabricar(pedidos, ["a", "b"], 1, medidor, (x) => x, 1000));
  });

  it("un conector toma clase y puntas; la tinta en cambiar toma color y grosor", () => {
    const [c] = fabricar([{ tipo: "conector", desde: "a", hasta: "b", estilo: { clase: "agente", punta_fin: "rombo", punta_inicio: "circulo" } }], ["conn-a"], 1, medidor, (x) => x, 1000, med);
    expect(c).toMatchObject({ kind: "agente", headEnd: "rombo", arrowEnd: true, headStart: "circulo" });
  });
});

describe("conectores ruteados como los de la mano", () => {
  it("un conector creado por el agente nace con su ruta (sin points no se pinta)", async () => {
    const f = ventana();
    await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "p", elementos: [{ tipo: "conector", desde: "rect-1", hasta: "text-1", estilo: { clase: "agente" } }] }, ejecutar);
    const c = (f.pagina.documento.elements as Elemento[]).find((e) => e.id === "conn-e13wu1of-0")!;
    expect((c.points as unknown[]).length).toBeGreaterThanOrEqual(2);
  });

  it("mover una figura con sfmap_cambiar re-rutea sus conectores en el mismo paso", async () => {
    const f = ventana("p");
    await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "rect-1", y: 200 }] }, ejecutar);
    const c = (f.pagina.documento.elements as Elemento[]).find((e) => e.id === "conn-1")!;
    expect((c.points as unknown[]).length).toBeGreaterThanOrEqual(2);
    expect(f.estado.reemplazos).toBe(1);
  });
});

describe("sfmap_cambiar con estilo", () => {
  it("con el mapa abierto entra como un paso, trae antes.estilo y repetir no cambia nada", async () => {
    const f = ventana("p");
    const api = new ApiPuente(f.v);
    const args = { pagina: "p", cambios: [{ id: "rect-1", estilo: { relleno: "verde", opacidad: 0.5 } }] };
    const r = await api.atender("sfmap_cambiar", args, ejecutar) as { ok: { elementos: { cambiado: string[]; antes: Record<string, unknown> }[]; en_ventana: boolean } };
    expect(r.ok.en_ventana).toBe(true);
    expect(r.ok.elementos[0].cambiado).toEqual(["estilo"]);
    expect(r.ok.elementos[0].antes).toEqual({ estilo: { relleno: "tema", opacidad: 1 } });
    expect(f.estado.reemplazos).toBe(1);
    const rect = (f.pagina.documento.elements as Elemento[]).find((e) => e.id === "rect-1")!;
    expect(rect).toMatchObject({ color: { explicit: true, fill: color("verde", paletas.RELLENOS) }, opacity: 0.5 });
    const r2 = await api.atender("sfmap_cambiar", args, { ...ejecutar, clave: "K2" }) as { ok: { sin_cambios: boolean } };
    expect(r2.ok.sin_cambios).toBe(true);
    expect(f.estado.reemplazos).toBe(1);
  });

  it("la letra grande de un bloque de texto se re-maqueta (alto nuevo) y el mapa cerrado se guarda", async () => {
    const f = ventana();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "text-1", estilo: { tamano: 40, cursiva: true } }] }, ejecutar) as { ok: { elementos: { height: number }[] } };
    expect(r.ok.elementos[0].height).toBe(Math.ceil(40 * 1.2));
    expect(f.estado.guardados).toBe(1);
    const t = (f.pagina.documento.elements as Elemento[]).find((e) => e.id === "text-1")!;
    expect(t.style).toMatchObject({ size: 40, italic: true });
  });

  it("un conector admite estilo, pero no x; relleno en un conector dice qué campos sí", async () => {
    const api = new ApiPuente(ventana("p").v);
    const ok = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "conn-1", estilo: { clase: "fragil" } }] }, ejecutar) as { ok: { elementos: { cambiado: string[] }[] } };
    expect(ok.ok.elementos[0].cambiado).toEqual(["estilo"]);
    const mal = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "conn-1", estilo: { relleno: "rojo" } }] }, ejecutar) as { error: { codigo: string; detalles: { campo: string }; que_hacer: string } };
    expect(mal.error.codigo).toBe("PARAMETRO_INVALIDO");
    expect(mal.error.detalles.campo).toBe("cambios[0].estilo.relleno");
    expect(mal.error.que_hacer).toContain("clase");
    const mover = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "conn-1", x: 4 }] }, ejecutar) as { error: { detalles: { campo: string } } };
    expect(mover.error.detalles.campo).toBe("cambios[0].x");
  });
});
