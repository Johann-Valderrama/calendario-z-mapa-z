import { describe, expect, it } from "vitest";
import type { Documento, Elemento, Medidor } from "../modelo";
import { editable, escribir, remaquetar, textoEditable, type MedidorTexto } from "../editor-texto/texto";
import { ApiPuente, type Ctx, type PaginaLeida, type Ventana } from "./api";
import { idsDerivados, parteDeClave } from "./fabricar";
import { acotarZoomOrden, aplicarOrden, interpretarOrden, type PuertasOrden } from "./orden";
import { acotado, prefijoGrafemas, resumen } from "./resumen";
import { validar } from "./validar";

describe("orden.json (Puente.swift:38-46)", () => {
  it("lee las 8 claves y solo como texto (zoom como número)", () => {
    const o = interpretarOrden({ abrir: "p", centrar: "c", doc: "d.md", enfocar: "e", ficha: "f", embed: "x", zoom: 2, tareasVista: "siete" });
    expect(o).toEqual({ abrir: "p", centrar: "c", doc: "d.md", enfocar: "e", ficha: "f", embed: "x", zoom: 2, tareasVista: "siete" });
    expect(interpretarOrden({ abrir: 3, centrar: "c", zoom: "2" })).toEqual({ centrar: "c" });
  });

  it("sin ninguna clave de destino se ignora entera, aunque traiga zoom o tareasVista", () => {
    expect(interpretarOrden({ zoom: 2 })).toBeNull();
    expect(interpretarOrden({ tareasVista: "hoy" })).toBeNull();
    expect(interpretarOrden([])).toBeNull();
    expect(interpretarOrden("x")).toBeNull();
  });

  const falsas = (actual: string | null) => {
    const llamadas: string[] = [];
    const p: PuertasOrden = {
      actual: () => actual,
      ponerCentrarPendiente: (id) => { llamadas.push(`pendiente:${id}`); },
      abrir: async (id) => { llamadas.push(`abrir:${id}`); return true; },
      centrar: (id) => { llamadas.push(`centrar:${id}`); return true; },
      doc: (r) => { llamadas.push(`doc:${r}`); },
      enfocar: (id) => { llamadas.push(`enfocar:${id}`); return true; },
      vistaTareas: (v) => { llamadas.push(`vista:${v}`); },
      zoom: (z) => { llamadas.push(`zoom:${z}`); },
      ficha: (id) => { llamadas.push(`ficha:${id}`); },
      embed: (id) => { llamadas.push(`embed:${id}`); },
    };
    return { p, llamadas };
  };

  it("aplica en el orden del original: abrir (con centrar pendiente), doc, enfocar, vista, zoom, ficha, embed", async () => {
    const { p, llamadas } = falsas("otra");
    await aplicarOrden({ abrir: "p", centrar: "c", doc: "d.md", enfocar: "e", ficha: "f", embed: "x", zoom: 12, tareasVista: "todo" }, p);
    expect(llamadas).toEqual(["pendiente:c", "abrir:p", "doc:d.md", "enfocar:e", "vista:todo", "zoom:8", "ficha:f", "embed:x"]);
  });

  it("si ya es el abierto no lo reabre y centra directo; zoom no finito o <= 0 no hace nada", async () => {
    const { p, llamadas } = falsas("p");
    await aplicarOrden({ abrir: "p", centrar: "c", zoom: 0 }, p);
    await aplicarOrden({ centrar: "d", zoom: -1 }, p);
    expect(llamadas).toEqual(["centrar:c", "centrar:d"]);
  });

  it("el zoom se recorta a 0,02..8", () => {
    expect([acotarZoomOrden(0.001), acotarZoomOrden(3), acotarZoomOrden(50)]).toEqual([0.02, 3, 8]);
  });
});

describe("resumen de seleccion.json (Puente.swift:61-70)", () => {
  it("figura con rol y forma, título hasta 120 grafemas y los campos crudos", () => {
    const largo = "👍🏽".repeat(130);
    const e = { id: "rect-1", type: "shape", shape: "pill", role: "drawn", text: [{ kind: "title", text: largo }], link: "x", decision: { a: 1 } } as Elemento;
    const r = resumen(e);
    expect(r).toMatchObject({ id: "rect-1", tipo: "shape", rol: "drawn", forma: "pill", link: "x", decision: { a: 1 } });
    expect(r.titulo).toBe("👍🏽".repeat(120));
    expect(prefijoGrafemas("abc", 2)).toBe("ab");
  });

  it("seleccion.json: sección con su título completo, como el original; sin texto no hay título", () => {
    expect(resumen({ id: "s", type: "frame", title: "Ventas" } as Elemento)).toEqual({ id: "s", tipo: "frame", titulo: "Ventas" });
    expect(resumen({ id: "c", type: "connector" } as Elemento)).toEqual({ id: "c", tipo: "connector" });
  });
});

describe("esquemas estrictos", () => {
  it("un parámetro que no existe es PARAMETRO_DESCONOCIDO, también dentro de un elemento", () => {
    expect(validar("sfmap_mapas", { calendar: "x" })?.codigo).toBe("PARAMETRO_DESCONOCIDO");
    const e = validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 }, forma: "rect" }] });
    expect(e?.codigo).toBe("PARAMETRO_DESCONOCIDO");
    expect(e?.queHacer).toContain("`clave` = `detalles.clave`");
  });

  it("zoom fuera de rango dice el rango y lo recibido", () => {
    const e = validar("sfmap_abrir", { pagina: "p", zoom: 12 });
    expect(e?.codigo).toBe("PARAMETRO_INVALIDO");
    expect(e?.queHacer).toBe("zoom debe ser un número de 0,02 a 8; recibí 12. Corrígelo y repite.");
  });

  it("obligatorios, tipos y la clave no cuenta como desconocida", () => {
    expect(validar("sfmap_crear", { elementos: [] })?.detalles).toMatchObject({ campo: "pagina" });
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "rombo", centro: { x: 0, y: 0 } }] })?.detalles).toMatchObject({ campo: "elementos[0].tipo" });
    expect(validar("sfmap_crear", { pagina: "p", elementos: [{ tipo: "conector", desde: "a", hasta: "b" }], clave: "k" })).toBeNull();
    expect(validar("sfmap_estado", {})).toBeNull();
  });
});

describe("ids derivados de la clave (Crear.swift:22-27)", () => {
  it("la parte de la clave es la misma que calcula el Rust", () => {
    expect(parteDeClave("ffffffffff" + "0".repeat(54))).toBe("e13wu1of");
    expect(parteDeClave("0".repeat(64))).toBe("00000000");
  });

  it("prefijo de la fábrica y posición en base 36", () => {
    const ids = idsDerivados("ffffffffff", [
      { tipo: "nota", centro: { x: 0, y: 0 } }, { tipo: "figura", forma: "ellipse", centro: { x: 0, y: 0 } },
      { tipo: "conector", desde: "a", hasta: "b" },
    ]);
    expect(ids).toEqual(["sticky-e13wu1of-0", "ellipse-e13wu1of-1", "conn-e13wu1of-2"]);
  });
});

const medidor: Medidor = {
  cortar: (t) => ({ lineas: [t], ancho: t.length * 10, alto: 24 }),
  ajustar: (t, e) => ({ lineas: [t], alto: 24, tamano: e.size }),
  medir: (t) => t.length * 8,
};
const medidorTexto: MedidorTexto = { ...medidor, altoNatural: () => 20 };

function ventanaFalsa(op: { abierto?: string } = {}) {
  const paginas = new Map<string, PaginaLeida>([
    ["pag-01", { id: "pag-01", nombre: "Mapa de prueba MCP", version: 7, documento: { schemaVersion: 4, elements: [
      { id: "section-p1-0", type: "frame", title: "Ventas", x: 0, y: 0, width: 400, height: 300, zIndex: -100 },
      { id: "rect-p1-1", type: "shape", shape: "rect", role: "drawn", x: 100, y: 140, width: 180, height: 120, zIndex: 2,
        text: [{ kind: "title", text: "Cotizar" }] },
    ] } as Documento }],
    ["pag-02", { id: "pag-02", nombre: "Otro", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento }],
  ]);
  const estado = {
    sel: new Set<string>(), ocupado: null as null | "editando" | "guardando" | "sin_guardar", guardados: 0, conflictos: 0,
    modo: "local" as "local" | "nube" | "incompleta", soloLectura: false, carpetas: [] as { id: string; nombre: string; madre: string | null }[],
    carpetaDe: new Map<string, string>(), sucio: false, arrancado: true, reemplazos: 0,
  };
  const v: Ventana = {
    arrancado: () => estado.arrancado,
    esperarArranque: async () => estado.arrancado,
    modo: () => estado.modo,
    rutas: async () => ({ aislada: true, soloLectura: estado.soloLectura }),
    abierta: () => (op.abierto ? { id: op.abierto, nombre: paginas.get(op.abierto)!.nombre, version: paginas.get(op.abierto)!.version, sucio: estado.sucio } : null),
    elementos: () => (op.abierto ? (paginas.get(op.abierto)!.documento.elements as Elemento[]) : []),
    seleccion: () => estado.sel,
    ocupacion: (cambia, crear) => (estado.ocupado === "editando" ? "editando" : cambia || crear ? estado.ocupado : null),
    listar: async () => ({ paginas: [...paginas.values()].map((p) => ({ id: p.id, nombre: p.nombre, carpeta: estado.carpetaDe.get(p.id) ?? null })), carpetas: estado.carpetas }),
    leerPagina: async (id) => {
      const p = paginas.get(id);
      if (!p) throw Object.assign(new Error("no"), { codigo: "no_existe" });
      return structuredClone(p);
    },
    guardarPagina: async (id, version, doc) => {
      const p = paginas.get(id)!;
      if (estado.conflictos > 0) { estado.conflictos--; throw { codigo: "conflicto" }; }
      if (version !== p.version) throw { codigo: "conflicto" };
      estado.guardados++;
      paginas.set(id, { ...p, version: p.version + 1, documento: doc });
      return p.version + 1;
    },
    falloDe: (e) => {
      const f = e as { codigo?: string; tipo?: "rechazo" | "limite" | "incierto"; aviso?: string; reintentarEnS?: number };
      if (f.tipo) return { tipo: f.tipo, aviso: f.aviso ?? "", reintentarEnS: f.reintentarEnS };
      return { tipo: f.codigo === "conflicto" ? "conflicto" : "otro", aviso: "" };
    },
    simular: () => ({ camara: { x: 0, y: 0, zoom: 1 }, seleccion: [] }),
    abrirEnVentana: async () => true,
    aplicarVista: () => undefined,
    camara: () => ({ x: 0, y: 0, zoom: 1 }),
    agregarEnVentana: (nuevos) => { if (op.abierto) (paginas.get(op.abierto)!.documento.elements as Elemento[]).push(...nuevos); },
    quitarEnVentana: (ids) => {
      if (!op.abierto) return;
      const p = paginas.get(op.abierto)!;
      p.documento = { ...p.documento, elements: (p.documento.elements as Elemento[]).filter((e) => !ids.has(String(e.id))) };
    },
    reemplazarEnVentana: (nuevos) => {
      estado.reemplazos++;
      if (!op.abierto) return;
      const els = paginas.get(op.abierto)!.documento.elements as Elemento[];
      for (const n of nuevos) { const i = els.findIndex((e) => e.id === n.id); if (i >= 0) els[i] = n; }
    },
    borrarEnVentana: () => undefined,
    escritor: {
      escribir: (e, t) => escribir(e, t, medidorTexto),
      remaquetar: (e) => remaquetar(e, medidorTexto),
      textoDe: textoEditable,
      admiteTexto: editable,
      medidorEstilo: medidorTexto,
    },
    guardarVentana: async () => null,
    recargarTrasChoque: async () => undefined,
    zSiguiente: () => 3,
    medidor,
    dormir: async () => undefined,
    rasterizarSvg: async () => "data:image/png;base64,",
    foto: async () => null,
  };
  return { v, paginas, estado };
}

const ejecutar: Ctx = { cliente: "mcp", fase: "ejecutar", clave: "K", semilla: "ffffffffff" + "0".repeat(54) };

describe("API sobre una ventana falsa", () => {
  it("abrir vacío o con solo zoom es PARAMETRO_INVALIDO en la fase de esquema", async () => {
    const api = new ApiPuente(ventanaFalsa().v);
    const r = await api.atender("sfmap_abrir", { zoom: 2 }, { cliente: "mcp", fase: "validar" }) as { error: { codigo: string; que_hacer: string } };
    expect(r.error.codigo).toBe("PARAMETRO_INVALIDO");
    expect(r.error.que_hacer).toContain("sfmap_abrir necesita `pagina`, `centrar` o `enfocar`");
  });

  it("crear en un mapa cerrado: escribe una vez, repetir da repetida y conecta un ref", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-01", si_version: 7, elementos: [
      { ref: "nueva", tipo: "figura", forma: "rect", texto: "Enviar propuesta", centro: { x: 440, y: 200 } },
      { tipo: "conector", desde: "rect-p1-1", hasta: "nueva" }] };
    const r1 = await api.atender("sfmap_crear", args, ejecutar) as { ok: Record<string, unknown> };
    expect(r1.ok).toMatchObject({ resultado: "confirmado", pagina: { id: "pag-01", version: 8 }, en_ventana: false });
    expect(r1.ok.elementos).toEqual([
      { ref: "nueva", id: "rect-e13wu1of-0", tipo: "shape", x: 350, y: 140, width: 180, height: 120 },
      { ref: null, id: "conn-e13wu1of-1", tipo: "connector", x: 0, y: 0, width: 0, height: 0 }]);
    const guardado = f.paginas.get("pag-01")!.documento.elements as Elemento[];
    expect(guardado.find((e) => e.id === "conn-e13wu1of-1")).toMatchObject({ fromId: "rect-p1-1", toId: "rect-e13wu1of-0" });
    const r2 = await api.atender("sfmap_crear", args, ejecutar) as { ok: Record<string, unknown> };
    expect(r2.ok).toMatchObject({ resultado: "confirmado", repetida: true, pagina: { version: 8 } });
    expect(f.estado.guardados).toBe(1);
  });

  it("el orden de las comprobaciones: si_version vieja da CAMBIO_DESDE_LA_VISTA; un conector a nada, ELEMENTO_NO_EXISTE", async () => {
    const api = new ApiPuente(ventanaFalsa().v);
    const nota = { tipo: "nota", centro: { x: 0, y: 0 } };
    const r1 = await api.atender("sfmap_crear", { pagina: "pag-01", si_version: 3, elementos: [nota] }, ejecutar) as { error: { codigo: string; detalles: unknown } };
    expect(r1.error).toMatchObject({ codigo: "CAMBIO_DESDE_LA_VISTA", detalles: { version_actual: 7 } });
    const r2 = await api.atender("sfmap_crear", { pagina: "pag-01", elementos: [{ tipo: "conector", desde: "rect-p1-1", hasta: "nada" }] }, ejecutar) as { error: { codigo: string; detalles: unknown } };
    expect(r2.error).toMatchObject({ codigo: "ELEMENTO_NO_EXISTE", detalles: { campo: "elementos[0].hasta" } });
    const r3 = await api.atender("sfmap_crear", { pagina: "Nada", elementos: [nota] }, ejecutar) as { error: { codigo: string } };
    expect(r3.error.codigo).toBe("MAPA_NO_EXISTE");
  });

  it("dos conflictos seguidos con el mapa cerrado son ESCRITURA_CRUZADA y no queda nada escrito", async () => {
    const f = ventanaFalsa();
    f.estado.conflictos = 2;
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 } }] }, ejecutar) as { error: { codigo: string } };
    expect(r.error.codigo).toBe("ESCRITURA_CRUZADA");
    expect(f.paginas.get("pag-02")!.documento.elements).toEqual([]);
  });

  it("con el mapa abierto y la persona editando, MAPA_OCUPADO tras esperar; pero una clave ya escrita da repetida", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.ocupado = "editando";
    const api = new ApiPuente(f.v);
    const r = await api.atender("sfmap_crear", { pagina: "pag-01", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 } }] }, ejecutar) as { error: { codigo: string; detalles: unknown } };
    expect(r.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo: "editando", pagina: "pag-01" } });
    (f.paginas.get("pag-01")!.documento.elements as Elemento[]).push({ id: "sticky-e13wu1of-0", type: "shape", x: 1, y: 2, width: 3, height: 4 } as Elemento);
    const r2 = await api.atender("sfmap_crear", { pagina: "pag-01", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 } }] }, ejecutar) as { ok: Record<string, unknown> };
    expect(r2.ok).toMatchObject({ repetida: true, en_ventana: true });
  });

  it("leer pagina con cursor y, si el mapa cambia a mitad, CAMBIO_DESDE_LA_VISTA", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const r1 = await api.atender("sfmap_leer", { pagina: "pag-01", limite: 1 }, ejecutar) as { ok: { elementos: unknown[]; siguiente_cursor: string; total: number } };
    expect(r1.ok.total).toBe(2);
    expect(r1.ok.elementos).toEqual([{ id: "section-p1-0", tipo: "frame", titulo: "Ventas", x: 0, y: 0, width: 400, height: 300 }]);
    const r2 = await api.atender("sfmap_leer", { pagina: "pag-01", limite: 1, cursor: r1.ok.siguiente_cursor }, ejecutar) as { ok: { elementos: { id: string }[]; siguiente_cursor: null } };
    expect(r2.ok.elementos[0].id).toBe("rect-p1-1");
    expect(r2.ok.siguiente_cursor).toBeNull();
    f.paginas.set("pag-01", { ...f.paginas.get("pag-01")!, version: 9 });
    const r3 = await api.atender("sfmap_leer", { pagina: "pag-01", limite: 1, cursor: r1.ok.siguiente_cursor }, ejecutar) as { error: { codigo: string } };
    expect(r3.error.codigo).toBe("CAMBIO_DESDE_LA_VISTA");
    const r4 = await api.atender("sfmap_leer", {}, ejecutar) as { error: { codigo: string } };
    expect(r4.error.codigo).toBe("SIN_MAPA_ABIERTO");
  });

  it("abrir: un elemento que no está en el mapa destino es ELEMENTO_NO_EXISTE con la página", async () => {
    const api = new ApiPuente(ventanaFalsa({ abierto: "pag-02" }).v);
    const r = await api.atender("sfmap_abrir", { pagina: "pag-01", enfocar: "nada" }, ejecutar) as { error: { codigo: string; detalles: unknown } };
    expect(r.error).toMatchObject({ codigo: "ELEMENTO_NO_EXISTE", detalles: { pagina: "pag-01", id: "nada" } });
  });

  it("estado y selección marcan el contenido como no confiable", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.sel.add("rect-p1-1");
    const api = new ApiPuente(f.v);
    const e = await api.atender("sfmap_estado", {}, ejecutar) as { ok: Record<string, unknown> };
    expect(e.ok).toMatchObject({ version_contrato: "1.1", listo: true, biblioteca: { modo: "local", aislada: true, solo_lectura: false },
      abierto: { id: "pag-01", version: 7, cambios_sin_guardar: false }, contenido_no_confiable: true });
    const s = await api.atender("sfmap_seleccion", {}, ejecutar) as { ok: Record<string, unknown> };
    expect(s.ok).toMatchObject({ page_id: "pag-01", ids: ["rect-p1-1"], elementos: [{ id: "rect-p1-1", tipo: "shape", titulo: "Cotizar" }], siguiente_cursor: null });
  });
});

describe("códigos del contrato y fallos de la nube", () => {
  const nota = { tipo: "nota", centro: { x: 0, y: 0 } };
  const crear = { pagina: "pag-02", elementos: [nota] };
  type Err = { error: { codigo: string; que_hacer: string; detalles?: Record<string, unknown> } };
  type Ok = { ok: Record<string, unknown> };

  it("NUBE_INCOMPLETA, con la nube a medias, antes de leer nada", async () => {
    const f = ventanaFalsa();
    f.estado.modo = "incompleta";
    const r = await new ApiPuente(f.v).atender("sfmap_mapas", {}, ejecutar) as Err;
    expect(r.error.codigo).toBe("NUBE_INCOMPLETA");
  });

  it("AMBIGUO con dos mapas del mismo nombre y CARPETA_NO_EXISTE con una carpeta desconocida", async () => {
    const f = ventanaFalsa();
    f.paginas.set("pag-03", { id: "pag-03", nombre: "Otro", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento });
    const api = new ApiPuente(f.v);
    const a = await api.atender("sfmap_leer", { pagina: "Otro" }, ejecutar) as Err;
    expect(a.error).toMatchObject({ codigo: "AMBIGUO", detalles: { contenido_no_confiable: true } });
    expect((a.error.detalles!.candidatos as unknown[]).length).toBe(2);
    const c = await api.atender("sfmap_mapas", { carpeta: "nada" }, ejecutar) as Err;
    expect(c.error.codigo).toBe("CARPETA_NO_EXISTE");
  });

  it("SOLO_LECTURA sale antes del ensayo y no escribe", async () => {
    const f = ventanaFalsa();
    f.estado.soloLectura = true;
    const api = new ApiPuente(f.v);
    for (const ensayar of [false, true]) {
      const r = await api.atender("sfmap_crear", { ...crear, ensayar }, ejecutar) as Err;
      expect(r.error.codigo).toBe("SOLO_LECTURA");
    }
    expect(f.estado.guardados).toBe(0);
  });

  it("ERROR_INTERNO cuando el guardado falla por otra causa", async () => {
    const f = ventanaFalsa();
    f.v.guardarPagina = async () => { throw { codigo: "io" }; };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", crear, ejecutar) as Err;
    expect(r.error.codigo).toBe("ERROR_INTERNO");
    expect(r.error.que_hacer).toContain("No se escribió nada");
  });

  it("MAPA_OCUPADO por guardando y por sin_guardar, con su texto", async () => {
    for (const motivo of ["guardando", "sin_guardar"] as const) {
      const f = ventanaFalsa({ abierto: "pag-01" });
      f.estado.ocupado = motivo;
      const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-01", elementos: [nota] }, ejecutar) as Err;
      expect(r.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo } });
      expect(r.error.que_hacer).toContain("No se escribió nada");
    }
  });

  it("un 4xx de la nube con el mapa cerrado o abierto es RECHAZO_REMOTO con su aviso y no deja nada", async () => {
    const f = ventanaFalsa();
    f.v.guardarPagina = async () => { throw { tipo: "rechazo", aviso: "HTTP 422: fila no vale" }; };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", crear, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "RECHAZO_REMOTO", detalles: { resultado: "rechazado", aviso: "HTTP 422: fila no vale", contenido_no_confiable: true } });
    const g = ventanaFalsa({ abierto: "pag-01" });
    let quitados = 0;
    g.v.guardarVentana = async () => ({ tipo: "rechazo", aviso: "HTTP 403: no" });
    g.v.quitarEnVentana = () => { quitados++; };
    const s = await new ApiPuente(g.v).atender("sfmap_crear", { pagina: "pag-01", elementos: [nota] }, ejecutar) as Err;
    expect([s.error.codigo, quitados]).toEqual(["RECHAZO_REMOTO", 1]);
  });

  it("un 5xx o la red caída es incierto, sin decir que no se escribió nada, con reconsultar_con", async () => {
    const f = ventanaFalsa();
    f.v.guardarPagina = async () => { throw { tipo: "incierto", aviso: "HTTP 503" }; };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", crear, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "incierto", reconsultar_con: { herramienta: "sfmap_leer", argumentos: { pagina: "pag-02", ids: ["sticky-e13wu1of-0"] } } });
    expect(r.ok.que_hacer).not.toContain("No se escribió nada");
  });

  it("un 429 de la nube es LIMITE_DE_PETICIONES con su espera, también al leer", async () => {
    const f = ventanaFalsa();
    f.v.guardarPagina = async () => { throw { tipo: "limite", aviso: "HTTP 429", reintentarEnS: 7 }; };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", crear, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "LIMITE_DE_PETICIONES", detalles: { reintentar_en_s: 7 } });
    f.v.listar = async () => { throw { tipo: "limite", aviso: "HTTP 429", reintentarEnS: 5 }; };
    const l = await new ApiPuente(f.v).atender("sfmap_mapas", {}, ejecutar) as Err;
    expect(l.error).toMatchObject({ codigo: "LIMITE_DE_PETICIONES", detalles: { reintentar_en_s: 5 } });
  });

  it("un 4xx de la nube al leer es RECHAZO_REMOTO con el aviso, no ERROR_INTERNO", async () => {
    const f = ventanaFalsa();
    f.v.listar = async () => { throw { tipo: "rechazo", aviso: "HTTP 403 prohibido" }; };
    const l = await new ApiPuente(f.v).atender("sfmap_mapas", {}, ejecutar) as Err;
    expect(l.error).toMatchObject({ codigo: "RECHAZO_REMOTO", detalles: { resultado: "rechazado", aviso: "HTTP 403 prohibido" } });
  });

  it("los ids de la selección se paginan con sus elementos y la última página completa el total", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    const els = f.paginas.get("pag-01")!.documento.elements as Elemento[];
    for (let i = 0; i < 4; i++) els.push({ id: `n-${i}`, type: "shape", x: i, y: 0, width: 1, height: 1 } as Elemento);
    els.forEach((e) => f.estado.sel.add(String(e.id)));
    const api = new ApiPuente(f.v);
    const todos: string[] = [];
    let cursor: string | undefined;
    let paginas = 0;
    for (;;) {
      const r = await api.atender("sfmap_seleccion", { limite: 4, ...(cursor ? { cursor } : {}) }, ejecutar) as { ok: { ids: string[]; elementos: unknown[]; total: number; siguiente_cursor: string | null } };
      expect(r.ok.ids.length).toBe(r.ok.elementos.length);
      expect(r.ok.total).toBe(6);
      todos.push(...r.ok.ids);
      paginas++;
      if (!r.ok.siguiente_cursor) break;
      cursor = r.ok.siguiente_cursor;
    }
    expect([paginas, todos.length, new Set(todos).size]).toEqual([2, 6, 6]);
  });

  it("sfmap_mapas va por carpeta (como el panel) y después por nombre; los sueltos al final", async () => {
    const f = ventanaFalsa();
    f.estado.carpetas = [{ id: "c1", nombre: "Zeta", madre: null }, { id: "c2", nombre: "Alfa", madre: null }];
    f.estado.carpetaDe.set("pag-01", "c1");
    f.paginas.set("pag-03", { id: "pag-03", nombre: "Beta", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento });
    f.estado.carpetaDe.set("pag-03", "c2");
    const r = await new ApiPuente(f.v).atender("sfmap_mapas", {}, ejecutar) as { ok: { mapas: { id: string }[] } };
    expect(r.ok.mapas.map((m) => m.id)).toEqual(["pag-03", "pag-01", "pag-02"]);
  });
});

describe("cobertura del contrato (6b2)", () => {
  type Err = { error: { codigo: string; que_hacer: string; detalles?: Record<string, unknown> } };
  type Ok = { ok: Record<string, any> };
  const nota = { tipo: "nota", texto: "uno", centro: { x: 0, y: 0 } };

  it("con el mapa abierto, un incierto deja lo agregado y el reintento con la misma clave lo reconoce sin duplicar", async () => {
    const f = ventanaFalsa({ abierto: "pag-02" });
    f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-02", elementos: [nota] };
    const r1 = await api.atender("sfmap_crear", args, ejecutar) as Ok;
    expect(r1.ok.resultado).toBe("incierto");
    expect((f.paginas.get("pag-02")!.documento.elements as Elemento[]).length).toBe(1);
    f.estado.sucio = true;
    f.v.guardarVentana = async () => { f.estado.sucio = false; return null; };
    const r2 = await api.atender("sfmap_crear", args, ejecutar) as Ok;
    expect(r2.ok).toMatchObject({ resultado: "confirmado", repetida: true, en_ventana: true });
    expect((f.paginas.get("pag-02")!.documento.elements as Elemento[]).length).toBe(1);
  });

  it("el reintento tras un incierto con la nube que sí escribió (choque de versión) confirma mirando lo guardado; si no escribió, ESCRITURA_CRUZADA", async () => {
    const f = ventanaFalsa({ abierto: "pag-02" });
    let recargas = 0;
    f.v.recargarTrasChoque =async () => { recargas++; };
    f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-02", elementos: [nota] };
    await api.atender("sfmap_crear", args, ejecutar);
    f.estado.sucio = true;
    f.v.guardarVentana = async () => ({ codigo: "conflicto" });
    const r = await api.atender("sfmap_crear", args, ejecutar) as Ok;
    expect([r.ok.resultado, r.ok.repetida, recargas]).toEqual(["confirmado", true, 1]);
    const leer = f.v.leerPagina;
    f.v.leerPagina = async (id) => (id === "pag-02" ? { id, nombre: "Otro", version: 2, documento: { schemaVersion: 4, elements: [] } as Documento } : leer(id));
    const c = await api.atender("sfmap_crear", args, ejecutar) as Err;
    expect([c.error.codigo, (f.paginas.get("pag-02")!.documento.elements as Elemento[]).length, recargas]).toEqual(["ESCRITURA_CRUZADA", 0, 2]);
  });

  it("si la persona tiene algo sin guardar, el reintento tras un incierto no recarga la ventana: la mano gana", async () => {
    const f = ventanaFalsa({ abierto: "pag-02" });
    let recargas = 0;
    f.v.recargarTrasChoque =async () => { recargas++; };
    f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-02", elementos: [nota] };
    await api.atender("sfmap_crear", args, ejecutar);
    const guardado = structuredClone(f.paginas.get("pag-02")!);
    (f.paginas.get("pag-02")!.documento.elements as Elemento[]).push({ id: "de-la-persona", type: "shape", x: 0, y: 0, width: 1, height: 1 } as Elemento);
    f.v.leerPagina = async () => guardado;
    f.estado.sucio = true;
    f.v.guardarVentana = async () => ({ codigo: "conflicto" });
    const r = await api.atender("sfmap_crear", args, ejecutar) as Ok;
    expect([r.ok.resultado, r.ok.repetida, recargas]).toEqual(["confirmado", true, 0]);
    expect((f.paginas.get("pag-02")!.documento.elements as Elemento[]).some((e) => e.id === "de-la-persona")).toBe(true);
  });

  it("el reintento con la nube rechazando quita lo agregado y da RECHAZO_REMOTO", async () => {
    const f = ventanaFalsa({ abierto: "pag-02" });
    f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-02", elementos: [nota] };
    const enDisco = structuredClone(f.paginas.get("pag-02")!);
    await api.atender("sfmap_crear", args, ejecutar);
    f.v.leerPagina = async () => structuredClone(enDisco);
    f.estado.sucio = true;
    f.v.guardarVentana = async () => ({ tipo: "rechazo", aviso: "HTTP 422: no" });
    const r = await api.atender("sfmap_crear", args, ejecutar) as Err;
    expect(r.error.codigo).toBe("RECHAZO_REMOTO");
    expect((f.paginas.get("pag-02")!.documento.elements as Elemento[]).length).toBe(0);
  });

  it("ESCRITURA_CRUZADA con el mapa abierto: un choque, quita lo agregado, recarga y no queda nada", async () => {
    const f = ventanaFalsa({ abierto: "pag-02" });
    let recargas = 0;
    f.v.guardarVentana = async () => ({ codigo: "conflicto" });
    f.v.recargarTrasChoque =async () => { recargas++; };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Err;
    expect([r.error.codigo, recargas, (f.paginas.get("pag-02")!.documento.elements as Elemento[]).length]).toEqual(["ESCRITURA_CRUZADA", 1, 0]);
  });

  describe("la mano gana en cada camino que escribe o recarga la ventana (M1)", () => {
    const dePersona = { id: "de-la-persona", type: "shape", shape: "rect", role: "drawn", x: 9, y: 9, width: 50, height: 50 } as Elemento;
    const enVentana = (f: ReturnType<typeof ventanaFalsa>) => f.paginas.get("pag-02")!.documento.elements as Elemento[];
    const ids = (f: ReturnType<typeof ventanaFalsa>) => enVentana(f).map((e) => String(e.id));

    it("primer choque al escribir: si la persona editó mientras se guardaba, su cambio sobrevive y no se recarga", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      let recargas = 0;
      f.v.recargarTrasChoque =async () => { recargas++; enVentana(f).length = 0; };
      f.v.guardarVentana = async () => { enVentana(f).push(dePersona); return { codigo: "conflicto" }; };
      const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Err;
      expect([r.error.codigo, recargas, ids(f)]).toEqual(["ESCRITURA_CRUZADA", 0, ["de-la-persona"]]);
    });

    it("reintento tras incierto que no escribió, con algo de la persona sin guardar: no guarda por ella, quita lo del agente y da MAPA_OCUPADO", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      let recargas = 0, guardados = 0;
      f.v.recargarTrasChoque =async () => { recargas++; enVentana(f).length = 0; };
      f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
      const api = new ApiPuente(f.v);
      const enDisco = structuredClone(f.paginas.get("pag-02")!);
      const args = { pagina: "pag-02", elementos: [nota] };
      await api.atender("sfmap_crear", args, ejecutar);
      enVentana(f).push(dePersona);
      f.v.leerPagina = async () => structuredClone(enDisco);
      f.estado.sucio = true;
      f.v.guardarVentana = async () => { guardados++; return null; };
      const r = await api.atender("sfmap_crear", args, ejecutar) as Err;
      expect([r.error.codigo, r.error.detalles?.motivo, guardados, recargas, ids(f)]).toEqual(["MAPA_OCUPADO", "guardando", 0, 0, ["de-la-persona"]]);
    });

    it("reintento tras incierto que sí escribió, con algo de la persona sin guardar: confirma sin guardar ni recargar", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      let recargas = 0, guardados = 0;
      f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
      const api = new ApiPuente(f.v);
      const args = { pagina: "pag-02", elementos: [nota] };
      await api.atender("sfmap_crear", args, ejecutar);
      const enDisco = structuredClone(f.paginas.get("pag-02")!);
      enVentana(f).push(dePersona);
      f.v.leerPagina = async () => structuredClone(enDisco);
      f.v.recargarTrasChoque =async () => { recargas++; enVentana(f).length = 0; };
      f.estado.sucio = true;
      f.v.guardarVentana = async () => { guardados++; return null; };
      const r = await api.atender("sfmap_crear", args, ejecutar) as Ok;
      expect([r.ok.resultado, r.ok.repetida, guardados, recargas, ids(f).includes("de-la-persona")]).toEqual(["confirmado", true, 0, 0, true]);
    });

    it("reintento que guarda y choca: si la persona editó durante ese guardado, su cambio sobrevive y no se recarga", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      let recargas = 0;
      f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
      const api = new ApiPuente(f.v);
      const enDisco = structuredClone(f.paginas.get("pag-02")!);
      const args = { pagina: "pag-02", elementos: [nota] };
      await api.atender("sfmap_crear", args, ejecutar);
      f.v.leerPagina = async () => structuredClone(enDisco);
      f.v.recargarTrasChoque =async () => { recargas++; enVentana(f).length = 0; };
      f.estado.sucio = true;
      f.v.guardarVentana = async () => { enVentana(f).push(dePersona); return { codigo: "conflicto" }; };
      const r = await api.atender("sfmap_crear", args, ejecutar) as Err;
      expect([r.error.codigo, recargas, ids(f)]).toEqual(["ESCRITURA_CRUZADA", 0, ["de-la-persona"]]);
    });

    const recargaConEdicionDurante = (f: ReturnType<typeof ventanaFalsa>, cuenta: { recargas: number }) => {
      const recargar = async (igual?: () => boolean) => {
        enVentana(f).push(dePersona);
        if (igual && !igual()) return;
        cuenta.recargas++;
        enVentana(f).length = 0;
      };
      f.v.recargarTrasChoque = recargar;
    };

    it("tras un choque, si la persona editó durante la espera de la recarga, su cambio sobrevive y no se descarta", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      const cuenta = { recargas: 0 };
      f.v.guardarVentana = async () => ({ codigo: "conflicto" });
      recargaConEdicionDurante(f, cuenta);
      const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Err;
      expect([r.error.codigo, cuenta.recargas, ids(f)]).toEqual(["ESCRITURA_CRUZADA", 0, ["de-la-persona"]]);
    });

    it("en el reintento que confirma lo ya escrito, si la persona editó durante la espera de la recarga, su cambio sobrevive", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      const cuenta = { recargas: 0 };
      f.v.guardarVentana = async () => ({ tipo: "incierto", aviso: "HTTP 503" });
      const api = new ApiPuente(f.v);
      const args = { pagina: "pag-02", elementos: [nota] };
      await api.atender("sfmap_crear", args, ejecutar);
      const enDisco = structuredClone(f.paginas.get("pag-02")!);
      f.v.leerPagina = async () => structuredClone(enDisco);
      recargaConEdicionDurante(f, cuenta);
      f.estado.sucio = true;
      f.v.guardarVentana = async () => ({ codigo: "conflicto" });
      const r = await api.atender("sfmap_crear", args, ejecutar) as Ok;
      expect([r.ok.resultado, r.ok.repetida, cuenta.recargas, ids(f).includes("de-la-persona")]).toEqual(["confirmado", true, 0, true]);
    });

    it("antes de escribir, MAPA_OCUPADO ya impide empezar si la persona tiene algo sin guardar (y no toca su cambio)", async () => {
      const f = ventanaFalsa({ abierto: "pag-02" });
      enVentana(f).push(dePersona);
      f.estado.ocupado = "guardando";
      let guardados = 0;
      f.v.guardarVentana = async () => { guardados++; return null; };
      const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Err;
      expect([r.error.codigo, guardados, ids(f)]).toEqual(["MAPA_OCUPADO", 0, ["de-la-persona"]]);
    });
  });

  it("una clave que ya creó otra cosa en esos ids (la clave ya se podó) es CLAVE_REUSADA y no crea nada", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const r1 = await api.atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Ok;
    expect(r1.ok.resultado).toBe("confirmado");
    const r2 = await api.atender("sfmap_crear", { pagina: "pag-02", elementos: [{ tipo: "nota", texto: "otra cosa", centro: { x: 5, y: 5 } }] }, ejecutar) as Err;
    expect(r2.error.codigo).toBe("CLAVE_REUSADA");
    expect(f.estado.guardados).toBe(1);
    const r3 = await api.atender("sfmap_crear", { pagina: "pag-02", elementos: [nota] }, ejecutar) as Ok;
    expect(r3.ok.repetida).toBe(true);
  });

  it("MAPA_OCUPADO de abrir: editando siempre; guardando y sin_guardar solo si cambia de mapa", async () => {
    for (const motivo of ["editando", "guardando", "sin_guardar"] as const) {
      const f = ventanaFalsa({ abierto: "pag-01" });
      f.estado.ocupado = motivo;
      const api = new ApiPuente(f.v);
      const mismo = await api.atender("sfmap_abrir", { pagina: "pag-01", centrar: "rect-p1-1" }, ejecutar) as Ok | Err;
      const otro = await api.atender("sfmap_abrir", { pagina: "pag-02" }, ejecutar) as Err;
      expect("error" in mismo ? mismo.error.detalles?.motivo : "libre").toBe(motivo === "editando" ? "editando" : "libre");
      expect(otro.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo } });
      expect(otro.error.que_hacer).not.toContain("No se escribió nada");
    }
  });

  it("abrir con ensayar no mueve nada y dice si cambia de mapa; crear con ensayar no escribe ni registra la clave", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    let abiertas = 0;
    f.v.abrirEnVentana = async () => { abiertas++; return true; };
    const api = new ApiPuente(f.v);
    const a = await api.atender("sfmap_abrir", { pagina: "pag-02", ensayar: true }, ejecutar) as Ok;
    expect(a.ok).toMatchObject({ resultado: "ensayo", cambia_de_mapa: true, pagina: { id: "pag-02" } });
    expect(abiertas).toBe(0);
    const g = ventanaFalsa();
    const c = await new ApiPuente(g.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [nota], ensayar: true }, ejecutar) as Ok;
    expect(c.ok).toMatchObject({ resultado: "ensayo", pagina: { version: 1 } });
    expect(c.ok.elementos[0].id).toBe("sticky-e13wu1of-0");
    expect(g.estado.guardados).toBe(0);
  });

  it("crear texto, sección, tabla y código con sus tipos y el id derivado de la posición", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-02", elementos: [
      { tipo: "texto", texto: "Párrafo", centro: { x: 0, y: 0 } },
      { tipo: "seccion", titulo: "Zona", centro: { x: 400, y: 0 } },
      { tipo: "tabla", celdas: [["A", "B"], ["1", "2"]], centro: { x: 0, y: 400 } },
      { tipo: "codigo", codigo: "const a = 1;", lenguaje: "js", centro: { x: 400, y: 400 } },
    ] }, ejecutar) as Ok;
    expect(r.ok.resultado).toBe("confirmado");
    const guardados = f.paginas.get("pag-02")!.documento.elements as Elemento[];
    expect(guardados.map((e) => e.type)).toEqual(["text", "frame", "table", "code"]);
    expect(guardados.every((e, i) => String(e.id).endsWith(`-${i}`))).toBe(true);
    expect(textoDe(guardados[2])).toContain("A");
    expect(textoDe(guardados[3])).toContain("const a = 1;");
  });

  it("leer filtra por ids (con no_encontrados), tipos y texto, y da fromId y toId en un conector", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    (f.paginas.get("pag-01")!.documento.elements as Elemento[]).push({ id: "conn-x", type: "connector", fromId: "rect-p1-1", toId: "section-p1-0", zIndex: -1 } as Elemento);
    const api = new ApiPuente(f.v);
    const porIds = await api.atender("sfmap_leer", { ids: ["rect-p1-1", "no-hay"] }, ejecutar) as Ok;
    expect([porIds.ok.elementos.map((e: { id: string }) => e.id), porIds.ok.no_encontrados]).toEqual([["rect-p1-1"], ["no-hay"]]);
    const porTipo = await api.atender("sfmap_leer", { tipos: ["connector"] }, ejecutar) as Ok;
    expect(porTipo.ok.elementos).toHaveLength(1);
    expect(porTipo.ok.elementos[0]).toMatchObject({ id: "conn-x", fromId: "rect-p1-1", toId: "section-p1-0" });
    const porTexto = await api.atender("sfmap_leer", { texto: "COTIZ" }, ejecutar) as Ok;
    expect(porTexto.ok.elementos.map((e: { id: string }) => e.id)).toEqual(["rect-p1-1"]);
    const completo = await api.atender("sfmap_leer", { ids: ["rect-p1-1"], detalle: "completo" }, ejecutar) as Ok;
    expect(completo.ok.elementos[0]).toMatchObject({ text: [{ kind: "title", text: "Cotizar" }], role: "drawn" });
    expect(porIds.ok.pagina).toMatchObject({ abierta: true, cambios_sin_guardar: false });
    f.estado.sucio = true;
    const sucia = await api.atender("sfmap_leer", { ids: ["rect-p1-1"] }, ejecutar) as Ok;
    expect(sucia.ok.pagina.cambios_sin_guardar).toBe(true);
  });

  it("estado con la app arrancando dice listo false y contesta; las demás esperan y, si no arranca, APP_CERRADA", async () => {
    const f = ventanaFalsa();
    f.estado.arrancado = false;
    const api = new ApiPuente(f.v);
    const e = await api.atender("sfmap_estado", {}, ejecutar) as Ok;
    expect(e.ok.listo).toBe(false);
    const m = await api.atender("sfmap_mapas", {}, ejecutar) as Err;
    expect(m.error.codigo).toBe("APP_CERRADA");
  });

  it("la selección sin mapa abierto no es error y el filtro de mapas por carpeta solo trae esa carpeta", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const s = await api.atender("sfmap_seleccion", {}, ejecutar) as Ok;
    expect(s.ok).toMatchObject({ page_id: null, ids: [], elementos: [], total: 0 });
    f.estado.carpetas = [{ id: "c1", nombre: "Uno", madre: null }, { id: "c2", nombre: "Uno", madre: null }];
    f.estado.carpetaDe.set("pag-01", "c1");
    const ambigua = await api.atender("sfmap_mapas", { carpeta: "Uno" }, ejecutar) as Err;
    expect(ambigua.error.codigo).toBe("AMBIGUO");
    const solo = await api.atender("sfmap_mapas", { carpeta: "c1" }, ejecutar) as Ok;
    expect(solo.ok.mapas.map((x: { id: string }) => x.id)).toEqual(["pag-01"]);
  });

  it("los mensajes y que_hacer de los errores no citan nombres de mapa ni textos de elementos", async () => {
    const f = ventanaFalsa();
    f.paginas.set("pag-03", { id: "pag-03", nombre: "Otro", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento });
    f.estado.carpetas = [{ id: "c1", nombre: "CarpetaSecreta", madre: null }];
    const api = new ApiPuente(f.v);
    const errores = [
      await api.atender("sfmap_leer", { pagina: "Otro" }, ejecutar),
      await api.atender("sfmap_mapas", { carpeta: "Nada" }, ejecutar),
      await api.atender("sfmap_leer", { pagina: "Mapa de prueba MCP", cursor: "zzz" }, { ...ejecutar, fase: "validar" }),
    ] as Err[];
    for (const e of errores) {
      const texto = `${e.error.codigo} ${(e as unknown as { error: { mensaje: string } }).error.mensaje} ${e.error.que_hacer}`;
      expect(texto).not.toMatch(/Mapa de prueba MCP|CarpetaSecreta|Cotizar|Ventas/);
    }
  });
});

const textoDe = (e: Elemento) => JSON.stringify(e);

describe("topes del contrato en el borde exacto y uno más allá", () => {
  const nota = (texto?: string) => ({ tipo: "nota", centro: { x: 0, y: 0 }, ...(texto === undefined ? {} : { texto }) });
  const crear = (extra: Record<string, unknown>) => ({ pagina: "p", elementos: [nota()], ...extra });
  const pasa = (h: Parameters<typeof validar>[0], a: unknown) => validar(h, a)?.codigo ?? null;

  it("limite de 1 a 200 en las tres listas", () => {
    for (const h of ["sfmap_mapas", "sfmap_leer", "sfmap_seleccion"] as const) {
      expect([pasa(h, { limite: 0 }), pasa(h, { limite: 1 }), pasa(h, { limite: 200 }), pasa(h, { limite: 201 })]).toEqual(["PARAMETRO_INVALIDO", null, null, "PARAMETRO_INVALIDO"]);
    }
  });

  it("textos hasta 10 000 caracteres", () => {
    const t = "a".repeat(10_000);
    expect([pasa("sfmap_leer", { texto: t }), pasa("sfmap_leer", { texto: t + "a" })]).toEqual([null, "PARAMETRO_INVALIDO"]);
    expect([pasa("sfmap_crear", { pagina: "p", elementos: [nota(t)] }), pasa("sfmap_crear", { pagina: "p", elementos: [nota(t + "a")] })]).toEqual([null, "PARAMETRO_INVALIDO"]);
  });

  it("de 1 a 50 elementos por llamada", () => {
    const n = (k: number) => ({ pagina: "p", elementos: Array.from({ length: k }, () => nota()) });
    expect([pasa("sfmap_crear", n(0)), pasa("sfmap_crear", n(1)), pasa("sfmap_crear", n(50)), pasa("sfmap_crear", n(51))]).toEqual(["PARAMETRO_INVALIDO", null, null, "PARAMETRO_INVALIDO"]);
  });

  it("tabla de 1 a 100 filas y de 1 a 20 columnas", () => {
    const tabla = (filas: number, cols: number) => ({ pagina: "p", elementos: [{ tipo: "tabla", centro: { x: 0, y: 0 }, celdas: Array.from({ length: filas }, () => Array(cols).fill("c")) }] });
    expect([pasa("sfmap_crear", tabla(100, 20)), pasa("sfmap_crear", tabla(101, 1)), pasa("sfmap_crear", tabla(1, 21)), pasa("sfmap_crear", tabla(0, 1)), pasa("sfmap_crear", tabla(1, 0))])
      .toEqual([null, "PARAMETRO_INVALIDO", "PARAMETRO_INVALIDO", "PARAMETRO_INVALIDO", "PARAMETRO_INVALIDO"]);
  });

  it("ids hasta 1000, clave de 1 a 200, ref hasta 200 y lenguaje hasta 40", () => {
    expect([pasa("sfmap_leer", { ids: Array(1000).fill("x") }), pasa("sfmap_leer", { ids: Array(1001).fill("x") })]).toEqual([null, "PARAMETRO_INVALIDO"]);
    expect([pasa("sfmap_crear", crear({ clave: "" })), pasa("sfmap_crear", crear({ clave: "k".repeat(200) })), pasa("sfmap_crear", crear({ clave: "k".repeat(201) }))]).toEqual(["PARAMETRO_INVALIDO", null, "PARAMETRO_INVALIDO"]);
    const conRef = (r: string) => ({ pagina: "p", elementos: [{ ...nota(), ref: r }] });
    expect([pasa("sfmap_crear", conRef("r".repeat(200))), pasa("sfmap_crear", conRef("r".repeat(201)))]).toEqual([null, "PARAMETRO_INVALIDO"]);
    const codigo = (l: string) => ({ pagina: "p", elementos: [{ tipo: "codigo", centro: { x: 0, y: 0 }, codigo: "x", lenguaje: l }] });
    expect([pasa("sfmap_crear", codigo("l".repeat(40))), pasa("sfmap_crear", codigo("l".repeat(41)))]).toEqual([null, "PARAMETRO_INVALIDO"]);
  });

  it("el ancho de un texto no tiene tope superior y tiene que ser mayor que 0", () => {
    const texto = (ancho: number) => ({ pagina: "p", elementos: [{ tipo: "texto", centro: { x: 0, y: 0 }, texto: "t", ancho }] });
    expect([pasa("sfmap_crear", texto(100_000)), pasa("sfmap_crear", texto(0))]).toEqual([null, "PARAMETRO_INVALIDO"]);
  });

  it("sin limite, una lista trae 50 y el cursor sigue; un 429 sin Retry-After espera 30 s", async () => {
    const f = ventanaFalsa();
    const els = f.paginas.get("pag-02")!.documento.elements as Elemento[];
    for (let i = 0; i < 51; i++) els.push({ id: `n-${i}`, type: "shape", x: i, y: 0, width: 1, height: 1 } as Elemento);
    const api = new ApiPuente(f.v);
    const r = await api.atender("sfmap_leer", { pagina: "pag-02" }, ejecutar) as { ok: { elementos: unknown[]; siguiente_cursor: string | null } };
    expect([r.ok.elementos.length, typeof r.ok.siguiente_cursor]).toEqual([50, "string"]);
    f.v.listar = async () => { throw { tipo: "limite", aviso: "HTTP 429" }; };
    const l = await api.atender("sfmap_mapas", {}, ejecutar) as { error: { detalles: { reintentar_en_s: number } } };
    expect(l.error.detalles.reintentar_en_s).toBe(30);
  });
});

describe("ronda 4 de la 6b2", () => {
  type Ok = { ok: Record<string, any> };
  type Err = { error: { codigo: string; que_hacer: string } };

  it("en corto, la API corta a 120 el título (también de una sección) y name, link, evidence, relation y decision, y lo marca", async () => {
    const largo = "x".repeat(300);
    expect(acotado({ id: "s", tipo: "frame", titulo: largo, link: largo, decision: { a: largo }, relation: { a: 1 } }))
      .toEqual({ id: "s", tipo: "frame", titulo: "x".repeat(120), link: "x".repeat(120), relation: { a: 1 }, recortado: true });
    expect(acotado({ id: "c", tipo: "connector", titulo: "corto" })).toEqual({ id: "c", tipo: "connector", titulo: "corto" });
    const f = ventanaFalsa({ abierto: "pag-01" });
    const els = f.paginas.get("pag-01")!.documento.elements as Elemento[];
    els[0] = { ...els[0], title: largo, evidence: largo } as Elemento;
    f.estado.sel.add("section-p1-0");
    const api = new ApiPuente(f.v);
    const l = await api.atender("sfmap_leer", { ids: ["section-p1-0"] }, ejecutar) as Ok;
    const s = await api.atender("sfmap_seleccion", {}, ejecutar) as Ok;
    for (const e of [l.ok.elementos[0], s.ok.elementos[0]]) expect([e.titulo.length, e.evidence.length, e.recortado]).toEqual([120, 120, true]);
    const c = await api.atender("sfmap_leer", { ids: ["section-p1-0"], detalle: "completo" }, ejecutar) as Ok;
    expect(c.ok.elementos[0].title).toBe(largo);
    expect(resumen(els[0]).titulo).toBe(largo);
    const nota = { id: "n", type: "text", x: 0, y: 0, width: 220, height: 160, text: largo } as unknown as Elemento;
    const n = acotado(resumen(nota), nota);
    expect([String(n.titulo).length, n.recortado]).toEqual([120, true]);
    const notaCorta = { ...nota, text: "corta" } as unknown as Elemento;
    expect(acotado(resumen(notaCorta), notaCorta).recortado).toBeUndefined();
  });

  it("el cursor de sfmap_mapas se ata a la lista: si se crea un mapa entre dos páginas, CAMBIO_DESDE_LA_VISTA", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const p1 = await api.atender("sfmap_mapas", { limite: 1 }, ejecutar) as Ok;
    const p2 = await api.atender("sfmap_mapas", { limite: 1, cursor: p1.ok.siguiente_cursor }, ejecutar) as Ok;
    expect(p2.ok.mapas.length).toBe(1);
    f.paginas.set("pag-00", { id: "pag-00", nombre: "Aaa", version: 1, documento: { schemaVersion: 4, elements: [] } as Documento });
    const p3 = await api.atender("sfmap_mapas", { limite: 1, cursor: p1.ok.siguiente_cursor }, ejecutar) as Err;
    expect(p3.error.codigo).toBe("CAMBIO_DESDE_LA_VISTA");
    expect(p3.error.que_hacer).toContain("sin `cursor`");
  });

  it("el cursor de sfmap_mapas también cambia si se renombra la carpeta de un mapa entre dos páginas", async () => {
    const f = ventanaFalsa();
    f.estado.carpetas = [{ id: "c1", nombre: "Clientes", madre: null }];
    f.estado.carpetaDe.set("pag-01", "c1");
    const api = new ApiPuente(f.v);
    const p1 = await api.atender("sfmap_mapas", { limite: 1 }, ejecutar) as Ok;
    f.estado.carpetas = [{ id: "c1", nombre: "Proveedores", madre: null }];
    const p2 = await api.atender("sfmap_mapas", { limite: 1, cursor: p1.ok.siguiente_cursor }, ejecutar) as Err;
    expect(p2.error.codigo).toBe("CAMBIO_DESDE_LA_VISTA");
  });
});

describe("sfmap_cambiar sobre una ventana falsa", () => {
  type Err = { error: { codigo: string; que_hacer: string; detalles?: Record<string, unknown> } };
  type Ok = { ok: Record<string, unknown> & { elementos: Record<string, unknown>[] } };
  const validar = { cliente: "mcp", fase: "validar" } as const;
  const rect = (f: ReturnType<typeof ventanaFalsa>, pag = "pag-01") =>
    (f.paginas.get(pag)!.documento.elements as Elemento[]).find((e) => e.id === "rect-p1-1")!;

  it("mover con el mapa cerrado: escribe una vez, devuelve lo anterior y deja el resto igual", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", si_version: 7, cambios: [{ id: "rect-p1-1", x: 300, y: 50 }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", pagina: { id: "pag-01", version: 8 }, sin_cambios: false, en_ventana: false, contenido_no_confiable: true });
    expect(r.ok.elementos).toEqual([{ id: "rect-p1-1", tipo: "shape", x: 300, y: 50, width: 180, height: 120, cambiado: ["x", "y"], antes: { x: 100, y: 140 } }]);
    expect(rect(f)).toMatchObject({ x: 300, y: 50, width: 180, height: 120 });
    expect(f.estado.guardados).toBe(1);
  });

  it("editar texto y tamaño: el rótulo cambia, la caja se remaqueta y antes trae el texto anterior entero", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", texto: "Enviar propuesta", width: 240 }] }, ejecutar) as Ok;
    expect(r.ok.elementos[0]).toMatchObject({ width: 240, cambiado: ["width", "texto"], antes: { width: 180, texto: "Cotizar" } });
    const e = rect(f) as unknown as { width: number; text: { text: string }[] };
    expect([e.width, e.text[0].text]).toEqual([240, "Enviar propuesta"]);
  });

  it("repetir el mismo cambio no vuelve a escribir: sin_cambios, la misma versión, y antes de mirar si_version", async () => {
    const f = ventanaFalsa();
    const api = new ApiPuente(f.v);
    const args = { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 300 }] };
    await api.atender("sfmap_cambiar", args, ejecutar);
    const r = await api.atender("sfmap_cambiar", { ...args, si_version: 7 }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", pagina: { version: 8 }, sin_cambios: true });
    expect(r.ok.elementos[0]).toMatchObject({ cambiado: [], antes: {} });
    expect(f.estado.guardados).toBe(1);
  });

  it("ensayar devuelve cómo quedaría sin escribir", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", ensayar: true, cambios: [{ id: "rect-p1-1", y: 0 }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "ensayo", pagina: { version: 7 }, sin_cambios: false });
    expect(r.ok.elementos[0]).toMatchObject({ y: 0, cambiado: ["y"], antes: { y: 140 } });
    expect([f.estado.guardados, rect(f).y]).toEqual([0, 140]);
  });

  it("si_version vencida es CAMBIO_DESDE_LA_VISTA con la versión actual y no escribe", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", si_version: 3, cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "CAMBIO_DESDE_LA_VISTA", detalles: { version_actual: 7 } });
    expect(f.estado.guardados).toBe(0);
  });

  it("un id que no está es ELEMENTO_NO_EXISTE con su campo y nada se escribe, ni lo que sí existía", async () => {
    const f = ventanaFalsa();
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }, { id: "nada", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "ELEMENTO_NO_EXISTE", detalles: { campo: "cambios[1].id" } });
    expect([f.estado.guardados, rect(f).x]).toEqual([0, 100]);
  });

  it("un conector, un elemento con candado y un texto en una tabla son PARAMETRO_INVALIDO con su campo", async () => {
    const f = ventanaFalsa();
    (f.paginas.get("pag-01")!.documento.elements as Elemento[]).push(
      { id: "conn-1", type: "connector", fromId: "rect-p1-1", toId: "section-p1-0" } as Elemento,
      { id: "fija", type: "shape", locked: true, x: 0, y: 0, width: 10, height: 10 } as Elemento,
      { id: "tabla-1", type: "table", x: 0, y: 0, width: 100, height: 50 } as Elemento);
    const api = new ApiPuente(f.v);
    const casos: [Record<string, unknown>, string][] = [
      [{ id: "conn-1", x: 5 }, "cambios[0].x"], [{ id: "fija", x: 5 }, "cambios[0].id"], [{ id: "tabla-1", texto: "a" }, "cambios[0].texto"],
    ];
    for (const [cambio, campo] of casos) {
      const r = await api.atender("sfmap_cambiar", { pagina: "pag-01", cambios: [cambio] }, ejecutar) as Err;
      expect(r.error, campo).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo } });
    }
    expect(f.estado.guardados).toBe(0);
  });

  it("mover una sección no arrastra lo que tiene encima", async () => {
    const f = ventanaFalsa();
    await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "section-p1-0", x: 500 }] }, ejecutar);
    expect(rect(f)).toMatchObject({ x: 100, y: 140 });
  });

  it("en la fase de esquema, un id repetido, un cambio vacío y un campo que no existe se rechazan", async () => {
    const api = new ApiPuente(ventanaFalsa().v);
    const repetido = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a", x: 1 }, { id: "a", y: 1 }] }, validar) as Err;
    expect(repetido.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "cambios[1].id" } });
    const vacio = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a" }] }, validar) as Err;
    expect(vacio.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "cambios[0]" } });
    const raro = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a", color: "rojo" }] }, validar) as Err;
    expect(raro.error).toMatchObject({ codigo: "PARAMETRO_DESCONOCIDO", detalles: { campo: "cambios[0].color" } });
    const chico = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a", width: 2 }] }, validar) as Err;
    expect(chico.error.codigo).toBe("PARAMETRO_INVALIDO");
    const bueno = await api.atender("sfmap_cambiar", { pagina: "p", cambios: [{ id: "a", x: 1 }] }, validar);
    expect(bueno).toEqual({ ok: {} });
  });

  it("con el mapa abierto todo entra en UN solo paso de la ventana, y la persona sigue con su selección", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.sel.add("otro-elemento");
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }, { id: "section-p1-0", y: 2 }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", en_ventana: true });
    expect(r.ok.elementos.map((e) => e.id)).toEqual(["rect-p1-1", "section-p1-0"]);
    expect(f.estado.reemplazos).toBe(1);
    expect(f.estado.sel.has("otro-elemento")).toBe(true);
  });

  it("un elemento seleccionado por la persona no se pisa: MAPA_OCUPADO seleccionado, sin escribir y sin esperar", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.sel.add("rect-p1-1");
    const api = new ApiPuente(f.v);
    const r = await api.atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "section-p1-0", x: 9 }, { id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo: "seleccionado", pagina: "pag-01", id: "rect-p1-1" } });
    expect(r.error.que_hacer).toContain("relee con sfmap_leer");
    expect([f.estado.reemplazos, rect(f).x]).toEqual([0, 100]);
    const otro = await api.atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "section-p1-0", x: 9 }] }, ejecutar) as Ok;
    expect(otro.ok.resultado).toBe("confirmado");
  });

  it("un elemento seleccionado que ya está como se pide no estorba: sin_cambios", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.sel.add("rect-p1-1");
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 100 }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", sin_cambios: true });
  });

  it("con el editor abierto o arrastrando, MAPA_OCUPADO editando tras esperar", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.ocupado = "editando";
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo: "editando" } });
    expect(r.error.que_hacer).toContain("No se escribió nada");
    expect(f.estado.reemplazos).toBe(0);
  });

  it("si el mapa cambió mientras esperaba, o la persona lo guardó distinto, la mano gana: CAMBIO_DESDE_LA_VISTA", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.estado.sucio = false;
    const original = f.v.dormir;
    f.v.ocupacion = () => "guardando";
    f.v.dormir = async (ms) => { f.v.ocupacion = () => null; f.paginas.get("pag-01")!.version = 9; await original(ms); };
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", si_version: 7, cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "CAMBIO_DESDE_LA_VISTA", detalles: { version_actual: 9 } });
    expect(f.estado.reemplazos).toBe(0);
  });

  it("si la persona cambia de mapa mientras espera, el cambio va al archivo del mapa pedido y no al que quedó abierto", async () => {
    const op = { abierto: "pag-01" };
    const f = ventanaFalsa(op);
    const original = f.v.dormir;
    f.v.ocupacion = () => "editando";
    f.v.dormir = async (ms) => { f.v.ocupacion = () => null; op.abierto = "pag-02"; await original(ms); };
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", pagina: { id: "pag-01" }, en_ventana: false });
    expect([rect(f).x, f.estado.reemplazos, f.paginas.get("pag-02")!.documento.elements.length]).toEqual([1, 0, 0]);
  });

  it("sfmap_crear tampoco escribe en el mapa que la persona abrió durante la espera", async () => {
    const op = { abierto: "pag-01" };
    const f = ventanaFalsa(op);
    const original = f.v.dormir;
    f.v.ocupacion = () => "editando";
    f.v.dormir = async (ms) => { f.v.ocupacion = () => null; op.abierto = "pag-02"; await original(ms); };
    const r = await new ApiPuente(f.v).atender("sfmap_crear", { pagina: "pag-01", elementos: [{ tipo: "nota", centro: { x: 0, y: 0 } }] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", pagina: { id: "pag-01" }, en_ventana: false });
    expect(f.paginas.get("pag-02")!.documento.elements.length).toBe(0);
  });

  it("un choque de guardado devuelve los elementos a como estaban y da ESCRITURA_CRUZADA", async () => {
    const f = ventanaFalsa({ abierto: "pag-01" });
    f.v.guardarVentana = async () => ({ codigo: "conflicto" });
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1, texto: "otro" }] }, ejecutar) as Err;
    expect(r.error.codigo).toBe("ESCRITURA_CRUZADA");
    expect(rect(f)).toMatchObject({ x: 100 });
    expect(textoEditable(rect(f))).toBe("Cotizar");
  });

  it("con el mapa cerrado, dos conflictos seguidos son ESCRITURA_CRUZADA y no queda nada escrito", async () => {
    const f = ventanaFalsa();
    f.estado.conflictos = 2;
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error.codigo).toBe("ESCRITURA_CRUZADA");
    expect(rect(f).x).toBe(100);
  });

  it("SOLO_LECTURA sale antes que todo y dice cambies; un 4xx de la nube devuelve lo cambiado", async () => {
    const f = ventanaFalsa();
    f.estado.soloLectura = true;
    const s = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "nada", x: 1 }] }, ejecutar) as Err;
    expect(s.error.codigo).toBe("SOLO_LECTURA");
    expect(s.error.que_hacer).toContain("si quiere que cambies");
    const g = ventanaFalsa({ abierto: "pag-01" });
    g.v.guardarVentana = async () => ({ tipo: "rechazo", aviso: "HTTP 422" });
    const r = await new ApiPuente(g.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "RECHAZO_REMOTO", detalles: { aviso: "HTTP 422" } });
    expect(rect(g).x).toBe(100);
  });

  it("un 5xx de la nube es incierto con reconsultar_con por los ids pedidos y sin decir que no se escribió", async () => {
    const f = ventanaFalsa();
    f.v.guardarPagina = async () => { throw { tipo: "incierto", aviso: "HTTP 503" }; };
    const r = await new ApiPuente(f.v).atender("sfmap_cambiar", { pagina: "pag-01", cambios: [{ id: "rect-p1-1", x: 1 }, { id: "section-p1-0", y: 3 }] }, ejecutar) as { ok: Record<string, unknown> };
    expect(r.ok).toMatchObject({ resultado: "incierto", reconsultar_con: { herramienta: "sfmap_leer", argumentos: { pagina: "pag-01", ids: ["rect-p1-1", "section-p1-0"] } } });
    expect(String(r.ok.que_hacer)).toContain("sin_cambios: true");
    expect(String(r.ok.que_hacer)).not.toContain("No se escribió nada");
  });
});
