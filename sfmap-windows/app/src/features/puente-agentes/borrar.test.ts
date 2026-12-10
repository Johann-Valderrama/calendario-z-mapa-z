import { describe, expect, it } from "vitest";
import { borrar } from "../edicion";
import { editable, escribir, remaquetar, textoEditable, type MedidorTexto } from "../editor-texto/texto";
import type { Documento, Elemento, Medidor } from "../modelo";
import { ApiPuente, type Ctx, type PaginaLeida, type Ventana } from "./api";
import { validar } from "./validar";

const medidor: Medidor = {
  cortar: (t) => ({ lineas: [t], ancho: t.length * 10, alto: 24 }),
  ajustar: (t, e) => ({ lineas: [t], alto: 24, tamano: e.size }),
  medir: (t) => t.length * 8,
};
const med: MedidorTexto = { ...medidor, altoNatural: () => 20 };
const ejecutar: Ctx = { cliente: "mcp", fase: "ejecutar", clave: "K", semilla: "0".repeat(64) };
const validarCtx: Ctx = { cliente: "mcp", fase: "validar" };

const caja = { x: 0, y: 0, width: 100, height: 50 };
const inicial = (): Elemento[] => [
  { id: "a", type: "shape", shape: "rect", ...caja, zIndex: 1 } as Elemento,
  { id: "b", type: "shape", shape: "rect", ...caja, x: 300, zIndex: 2 } as Elemento,
  { id: "c", type: "shape", shape: "rect", ...caja, x: 600, zIndex: 3, locked: true } as Elemento,
  { id: "ab", type: "connector", fromId: "a", toId: "b", x: 0, y: 0, width: 0, height: 0, zIndex: -1, points: [] } as Elemento,
];

/** Una ventana con historial: cada edición apila el estado anterior, y Ctrl+Z lo saca, como el lienzo. */
function ventana(abierto: boolean) {
  const pagina: PaginaLeida = { id: "p", nombre: "P", version: 4, documento: { schemaVersion: 4, elements: inicial() } as Documento };
  let vivos = inicial();
  const historia: Elemento[][] = [];
  const estado = { sel: new Set<string>(), guardados: 0, conflictos: 0 };
  const editar = (f: (els: Elemento[]) => Elemento[]) => { historia.push(vivos); vivos = f(vivos); };
  const v = {
    arrancado: () => true, esperarArranque: async () => true, modo: () => "local",
    rutas: async () => ({ aislada: true, soloLectura: false }),
    abierta: () => (abierto ? { id: "p", nombre: "P", version: pagina.version, sucio: false } : null),
    elementos: () => (abierto ? vivos : []),
    seleccion: () => estado.sel, ocupacion: () => null,
    listar: async () => ({ paginas: [{ id: "p", nombre: "P", carpeta: null }], carpetas: [] }),
    leerPagina: async () => structuredClone(pagina),
    guardarPagina: async (_id: string, ver: number, doc: Documento) => {
      if (estado.conflictos > 0) { estado.conflictos--; throw { codigo: "conflicto" }; }
      if (ver !== pagina.version) throw { codigo: "conflicto" };
      estado.guardados++; pagina.documento = doc; return ++pagina.version;
    },
    falloDe: (e: unknown) => ({ tipo: (e as { codigo?: string }).codigo === "conflicto" ? "conflicto" : "otro", aviso: "" }),
    pasoActual: () => historia.length, descartarPaso: () => { if (!historia.length) return false; vivos = historia.pop()!; return true; },
    borrarEnVentana: (ids: ReadonlySet<string>) => editar((els) => borrar(els, ids)),
    agregarEnVentana: (n: Elemento[]) => editar((els) => [...els, ...n]),
    quitarEnVentana: () => undefined, reemplazarEnVentana: () => undefined,
    guardarVentana: async () => { if (estado.conflictos > 0) { estado.conflictos--; return { codigo: "conflicto" }; } pagina.version++; return null; },
    recargarTrasChoque: async () => undefined,
    escritor: { escribir: (e: Elemento, t: string) => escribir(e, t, med), remaquetar: (e: Elemento) => remaquetar(e, med), textoDe: textoEditable, admiteTexto: editable, medidorEstilo: med },
    zSiguiente: () => 5, medidor, dormir: async () => undefined, rasterizarSvg: async () => "",
  } as unknown as Ventana;
  const deshacer = () => { vivos = historia.pop()!; };
  return { v, pagina, estado, historia, vivos: () => vivos, deshacer };
}

type Ok = { ok: { resultado: string; borrados: { id: string; tipo: string }[]; no_encontrados: string[]; con_candado: string[]; sin_cambios: boolean; en_ventana: boolean; aviso?: string } };
type Err = { error: { codigo: string; detalles: Record<string, unknown>; que_hacer: string } };

describe("sfmap_borrar", () => {
  it("el esquema pide de 1 a 200 ids y un id repetido es PARAMETRO_INVALIDO", async () => {
    expect(validar("sfmap_borrar", { pagina: "p", ids: [] })?.detalles).toMatchObject({ campo: "ids" });
    expect(validar("sfmap_borrar", { pagina: "p", ids: Array.from({ length: 201 }, (_, i) => `x${i}`) })?.codigo).toBe("PARAMETRO_INVALIDO");
    expect(validar("sfmap_borrar", { pagina: "p", ids: ["a"], ensayar: true, si_version: 3 })).toBeNull();
    const r = await new ApiPuente(ventana(true).v).atender("sfmap_borrar", { pagina: "p", ids: ["a", "b", "a"] }, validarCtx) as Err;
    expect(r.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "ids[2]" } });
    expect(r.error.que_hacer).toContain("`clave` = `detalles.clave`");
  });

  it("con el mapa abierto borra en un solo paso, se lleva el conector huérfano y Ctrl+Z lo devuelve todo", async () => {
    const f = ventana(true);
    const r = await new ApiPuente(f.v).atender("sfmap_borrar", { pagina: "p", ids: ["a", "nada", "c"] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", en_ventana: true, sin_cambios: false, no_encontrados: ["nada"], con_candado: ["c"] });
    expect(r.ok.borrados.map((e) => [e.id, e.tipo])).toEqual([["a", "shape"], ["ab", "connector"]]);
    expect(r.ok.aviso).toBeUndefined();
    expect(f.historia).toHaveLength(1);
    expect(f.vivos().map((e) => e.id)).toEqual(["b", "c"]);
    f.deshacer();
    expect(f.vivos().map((e) => e.id)).toEqual(["a", "b", "c", "ab"]);
  });

  it("un ensayo dice lo que borraría sin tocar nada; repetir lo ya borrado da sin_cambios", async () => {
    const f = ventana(true);
    const api = new ApiPuente(f.v);
    const e = await api.atender("sfmap_borrar", { pagina: "p", ids: ["b"], ensayar: true }, ejecutar) as Ok;
    expect(e.ok.resultado).toBe("ensayo");
    expect(e.ok.borrados.map((x) => x.id)).toEqual(["b", "ab"]);
    expect(f.historia).toHaveLength(0);
    await api.atender("sfmap_borrar", { pagina: "p", ids: ["b"] }, ejecutar);
    const otra = await api.atender("sfmap_borrar", { pagina: "p", ids: ["b"] }, { ...ejecutar, clave: "K2" }) as Ok;
    expect(otra.ok).toMatchObject({ sin_cambios: true, borrados: [], no_encontrados: ["b"] });
    expect(f.historia).toHaveLength(1);
  });

  it("si la persona tiene seleccionado lo que se iba a borrar, MAPA_OCUPADO sin borrar", async () => {
    const f = ventana(true);
    f.estado.sel.add("ab");
    const r = await new ApiPuente(f.v).atender("sfmap_borrar", { pagina: "p", ids: ["a"] }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "MAPA_OCUPADO", detalles: { motivo: "seleccionado", id: "ab" } });
    expect(f.historia).toHaveLength(0);
  });

  it("con el mapa cerrado borra del archivo, avisa que no hay Ctrl+Z y respeta si_version", async () => {
    const f = ventana(false);
    const api = new ApiPuente(f.v);
    const vieja = await api.atender("sfmap_borrar", { pagina: "p", ids: ["a"], si_version: 1 }, ejecutar) as Err;
    expect(vieja.error.codigo).toBe("CAMBIO_DESDE_LA_VISTA");
    const r = await api.atender("sfmap_borrar", { pagina: "P", ids: ["b"] }, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ resultado: "confirmado", en_ventana: false });
    expect(r.ok.aviso).toContain("sfmap_abrir");
    expect((f.pagina.documento.elements as Elemento[]).map((e) => e.id)).toEqual(["a", "c"]);
    expect(f.estado.guardados).toBe(1);
  });

  it("un guardado cruzado con el mapa abierto devuelve lo borrado y es ESCRITURA_CRUZADA", async () => {
    const f = ventana(true);
    f.estado.conflictos = 1;
    const r = await new ApiPuente(f.v).atender("sfmap_borrar", { pagina: "p", ids: ["a"] }, ejecutar) as Err;
    expect(r.error.codigo).toBe("ESCRITURA_CRUZADA");
    expect(f.vivos().map((e) => e.id).sort()).toEqual(["a", "ab", "b", "c"]);
  });
});
