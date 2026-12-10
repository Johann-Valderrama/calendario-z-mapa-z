import { describe, expect, it } from "vitest";
import type { Documento, Elemento } from "../modelo";
import { ApiPuente, type Ctx, type Marco, type PaginaLeida, type Ventana } from "./api";
import { validar } from "./validar";

const ejecutar: Ctx = { cliente: "mcp", fase: "ejecutar" };
const validarCtx: Ctx = { cliente: "mcp", fase: "validar" };

const elementos = (): Elemento[] => [
  { id: "sec", type: "frame", x: 100, y: 100, width: 400, height: 300, zIndex: -100 } as Elemento,
  { id: "r", type: "shape", shape: "rect", x: 150, y: 150, width: 100, height: 50, zIndex: 1 } as Elemento,
];

function ventana(abierto: boolean, vacio = false) {
  const pagina: PaginaLeida = { id: "p", nombre: "P", version: 7, documento: { schemaVersion: 4, elements: vacio ? [] : elementos() } as Documento };
  const fotos: { els: number; marco: Marco | null; lado: number; oscuro: boolean }[] = [];
  const v = {
    arrancado: () => true, esperarArranque: async () => true, modo: () => "local",
    abierta: () => (abierto ? { id: "p", nombre: "P", version: 7, sucio: true } : null),
    elementos: () => (abierto ? (vacio ? [] : elementos()) : []),
    listar: async () => ({ paginas: [{ id: "p", nombre: "P", carpeta: null }], carpetas: [] }),
    leerPagina: async () => structuredClone(pagina),
    falloDe: () => ({ tipo: "otro", aviso: "" }),
    foto: async (els: readonly Elemento[], marco: Marco | null, lado: number, oscuro: boolean) => {
      fotos.push({ els: els.length, marco, lado, oscuro });
      if (!els.length && !marco) return null;
      const m = marco ?? { x: 0, y: 0, width: 600, height: 300 };
      return { datos: "iVBORw0KGgo=", marco: m, ancho: 1200, alto: 600, escala: 2 };
    },
  } as unknown as Ventana;
  return { v, fotos };
}

type Ok = { ok: { pagina: { id: string; cambios_sin_guardar: boolean }; marco: Marco; ancho: number; alto: number; escala: number; imagen: { mime: string; datos: string }; contenido_no_confiable: boolean } };
type Err = { error: { codigo: string; detalles: Record<string, unknown>; que_hacer: string } };

describe("sfmap_ver", () => {
  it("el esquema acepta seccion o marco, lado_max de 200 a 2000 y tema claro u oscuro", async () => {
    expect(validar("sfmap_ver", {})).toBeNull();
    expect(validar("sfmap_ver", { marco: { x: 0, y: 0, width: 10, height: 10 }, lado_max: 800, tema: "oscuro" })).toBeNull();
    expect(validar("sfmap_ver", { lado_max: 5000 })?.detalles).toMatchObject({ campo: "lado_max" });
    expect(validar("sfmap_ver", { marco: { x: 0, y: 0, width: 0, height: 10 } })?.detalles).toMatchObject({ campo: "marco.width" });
    const r = await new ApiPuente(ventana(true).v).atender("sfmap_ver", { seccion: "sec", marco: { x: 0, y: 0, width: 1, height: 1 } }, ejecutar) as Err;
    expect(r.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "marco" } });
    expect((await new ApiPuente(ventana(true).v).atender("sfmap_ver", {}, validarCtx) as { ok: unknown }).ok).toEqual({});
  });

  it("sin nada más fotografía el mapa abierto entero, con sus cambios sin guardar, y devuelve el PNG", async () => {
    const f = ventana(true);
    const r = await new ApiPuente(f.v).atender("sfmap_ver", {}, ejecutar) as Ok;
    expect(r.ok).toMatchObject({ pagina: { id: "p", cambios_sin_guardar: true }, ancho: 1200, alto: 600, escala: 2, imagen: { mime: "image/png", datos: "iVBORw0KGgo=" }, contenido_no_confiable: true });
    expect(f.fotos).toEqual([{ els: 2, marco: null, lado: 1200, oscuro: false }]);
  });

  it("una sección se fotografía con su caja y un margen; un id que no es sección es PARAMETRO_INVALIDO", async () => {
    const f = ventana(false);
    const api = new ApiPuente(f.v);
    const r = await api.atender("sfmap_ver", { pagina: "P", seccion: "sec", lado_max: 600, tema: "oscuro" }, ejecutar) as Ok;
    expect(r.ok.marco).toEqual({ x: 80, y: 80, width: 440, height: 340 });
    expect(f.fotos[0]).toMatchObject({ els: 2, lado: 600, oscuro: true });
    const mal = await api.atender("sfmap_ver", { pagina: "p", seccion: "r" }, ejecutar) as Err;
    expect(mal.error).toMatchObject({ codigo: "PARAMETRO_INVALIDO", detalles: { campo: "seccion" } });
    expect(mal.error.que_hacer).toContain("sfmap_leer");
  });

  it("un mapa vacío sin marco es PARAMETRO_INVALIDO y con marco da la foto", async () => {
    const f = ventana(true, true);
    const api = new ApiPuente(f.v);
    expect((await api.atender("sfmap_ver", {}, ejecutar) as Err).error.codigo).toBe("PARAMETRO_INVALIDO");
    const r = await api.atender("sfmap_ver", { marco: { x: 0, y: 0, width: 50, height: 40 } }, ejecutar) as Ok;
    expect(r.ok.marco).toEqual({ x: 0, y: 0, width: 50, height: 40 });
  });
});
