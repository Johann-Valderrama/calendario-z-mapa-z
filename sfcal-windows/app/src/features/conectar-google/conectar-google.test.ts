import { describe, expect, it } from "vitest";
import type { CalAccount, SyncHealth } from "../modelo";
import { ControladorConectar, type OpcionesControlador } from "./controlador";
import {
  aErrorConectar, etiquetaConErrorDeAuth, etiquetaInicial, etiquetaValida, normalizarEtiqueta, vistaDeError,
  type CodigoError,
} from "./logica";
import type { CuentaConectada, PuenteConectar } from "./puente";

const cuenta = (id: string): CalAccount => ({ id, email: `${id}@ejemplo.test` });
const err = (codigo: CodigoError, detalle = "") => ({ codigo, detalle });

describe("logica", () => {
  it("cada error del diseño trae su texto y su botón", () => {
    expect(vistaDeError(err("otra-cuenta"))).toEqual({
      codigo: "otra-cuenta", texto: "Iniciaste con otra cuenta: usa la misma con la que creaste la llave.",
      boton: { texto: "Volver a intentar", accion: "dar-permiso" },
    });
    expect(vistaDeError(err("sin-llave"))?.texto).toBe("Google ya no te muestra la llave: crea otra.");
    expect(vistaDeError(err("sin-llave"))?.boton?.accion).toBe("reabrir-llave");
    expect(vistaDeError(err("api-apagada"))).toMatchObject({ texto: "Falta activar el calendario.", boton: { accion: "reabrir-calendario" } });
    expect(vistaDeError(err("empresa"))).toMatchObject({ texto: "Tu empresa no lo permite: usa tu Gmail personal.", boton: null });
    expect(vistaDeError(err("sin-red"))).toMatchObject({ texto: expect.stringContaining("No hay conexión"), boton: { accion: "reintentar" } });
    expect(vistaDeError(err("cancelado"))).toBeNull();
    expect(vistaDeError(err("google", "HTTP 500: x"))?.texto).toBe("Google respondió con un error. (HTTP 500: x)");
    expect(vistaDeError(err("desconocido", "raro"))?.boton?.accion).toBe("reintentar");
  });

  it("normaliza lo que rechaza invoke", () => {
    expect(aErrorConectar({ codigo: "tiempo", detalle: "5 minutos" })).toEqual(err("tiempo", "5 minutos"));
    expect(aErrorConectar(new Error("x"))).toEqual(err("desconocido", "x"));
    expect(aErrorConectar("texto")).toEqual(err("desconocido", "texto"));
  });

  it("etiquetas", () => {
    expect(normalizarEtiqueta("  Trabajo Ñandú ")).toBe("trabajo-nandu");
    expect(etiquetaValida("trabajo-2")).toBe(true);
    for (const mala of ["", "Trabajo", "a b", "../x", "x".repeat(33), "ñ"]) expect(etiquetaValida(mala)).toBe(false);
    expect(etiquetaInicial([])).toBe("personal");
    expect(etiquetaInicial([cuenta("personal")])).toBeNull();
    expect(etiquetaInicial([cuenta("personal")], "personal")).toBe("personal");
  });

  it("C-5.10: detecta el error de refresco de una cuenta existente", () => {
    const cs = [cuenta("personal"), cuenta("trabajo")];
    const h = (mensaje: string): SyncHealth => ({ estado: "error", mensaje });
    expect(etiquetaConErrorDeAuth(h('refresh trabajo fallo (HTTP 400): {"error":"invalid_grant"}'), cs)).toBe("trabajo");
    expect(etiquetaConErrorDeAuth(h("x | refresh personal fallo (HTTP 401): no"), cs)).toBe("personal");
    expect(etiquetaConErrorDeAuth(h("refresh personal fallo (HTTP 503): caído"), cs)).toBeNull();
    expect(etiquetaConErrorDeAuth(h("refresh otra fallo (HTTP 400): x"), cs)).toBeNull();
    expect(etiquetaConErrorDeAuth({ estado: "ok", fecha: new Date(0) }, cs)).toBeNull();
  });
});

function puenteFalso() {
  const llamadas: string[] = [];
  const conectada: CuentaConectada = { etiqueta: "personal", email: "persona@ejemplo.test", permisos: "solo-usuario" };
  const r = {
    llamadas,
    red: null as null | ReturnType<typeof err>,
    llave: null as null | { nombre: string },
    errorLlave: null as null | ReturnType<typeof err>,
    guardada: true,
    permiso: [] as (ReturnType<typeof err> | CuentaConectada)[],
    reintento: [] as (ReturnType<typeof err> | CuentaConectada)[],
    conectada,
  };
  const resp = (cola: (ReturnType<typeof err> | CuentaConectada)[]) => {
    const x = cola.shift() ?? conectada;
    return "codigo" in x ? Promise.reject(x) : Promise.resolve(x);
  };
  const puente: PuenteConectar = {
    revisarRed: async () => { llamadas.push("red"); if (r.red) throw r.red; },
    abrirEnlace: async (c) => { llamadas.push(`enlace:${c}`); },
    vigilarDescargas: async () => { llamadas.push("vigilar"); },
    buscarLlave: async (c) => { llamadas.push(`buscar:${c}`); if (r.errorLlave) throw r.errorLlave; return r.llave; },
    usarLlaveGuardada: async (e) => { llamadas.push(`guardada:${e}`); return r.guardada; },
    darPermiso: (e, re) => { llamadas.push(`permiso:${e}:${re}`); return resp(r.permiso); },
    reintentarCuenta: () => { llamadas.push("reintentar"); return resp(r.reintento); },
    cancelar: async () => { llamadas.push("cancelar"); },
    olvidar: async () => { llamadas.push("olvidar"); },
    borrarLlave: async () => { llamadas.push("borrar"); },
  };
  return { r, puente };
}

function montar(cuentas: CalAccount[] = []) {
  const { r, puente } = puenteFalso();
  let tic: (() => void) | null = null;
  let recargas = 0;
  const o: OpcionesControlador = {
    cuentas: () => cuentas,
    recargarCuentas: async () => { recargas++; cuentas.push(cuenta("nueva")); },
    cada: (fn) => { tic = fn; return () => { tic = null; }; },
  };
  const c = new ControladorConectar(puente, o);
  const tictac = async () => { tic?.(); await new Promise((ok) => setTimeout(ok, 0)); };
  return { c, r, tictac, recargas: () => recargas, sondeando: () => tic !== null };
}

describe("controlador", () => {
  it("camino feliz de la primera cuenta: personal, sin preguntar nombre", async () => {
    const { c, r, tictac, recargas, sondeando } = montar();
    c.abrir();
    expect(c.estado).toMatchObject({ abierto: true, paso: "inicio", etiqueta: "personal", pedirEtiqueta: false, reconectar: false });
    await c.empezar();
    expect(c.estado.paso).toBe("llave");
    expect(sondeando()).toBe(true);
    await c.abrirEnlace("llave");
    await tictac();
    expect(c.estado.llave).toBeNull();
    r.llave = { nombre: "client_secret_12….json" };
    await tictac();
    expect(c.estado).toMatchObject({ paso: "calendario", llave: "client_secret_12….json" });
    expect(sondeando()).toBe(false);
    await c.yaActive();
    expect(c.estado.paso).toBe("permiso");
    await c.darPermiso();
    expect(c.estado).toMatchObject({ paso: "listo", cuenta: r.conectada, ocupado: null, error: null });
    expect(recargas()).toBe(1);
    await c.borrarLlave();
    expect(c.estado.llaveBorrada).toBe(true);
    c.cerrar();
    expect(c.estado.abierto).toBe(false);
    expect(r.llamadas).toEqual(["red", "vigilar", "enlace:llave", "buscar:false", "buscar:false", "permiso:personal:false", "borrar", "olvidar"]);
  });

  it("sin internet: aviso con Reintentar, que repite la revisión", async () => {
    const { c, r } = montar();
    c.abrir();
    r.red = err("sin-red", "dns");
    await c.empezar();
    expect(c.estado).toMatchObject({ paso: "inicio", ocupado: null, error: { codigo: "sin-red", boton: { accion: "reintentar" } } });
    r.red = null;
    await c.accion("reintentar");
    expect(c.estado).toMatchObject({ paso: "llave", error: null });
  });

  it("API apagada: el permiso queda pendiente y «Ya lo activé» guarda sin volver a Google", async () => {
    const { c, r, recargas } = montar();
    c.abrir();
    await c.empezar();
    r.llave = { nombre: "x" };
    await c.buscar(false);
    await c.yaActive();
    r.permiso.push(err("api-apagada"));
    await c.darPermiso();
    expect(c.estado).toMatchObject({ paso: "permiso", pendiente: true, error: { codigo: "api-apagada" } });
    await c.accion("reabrir-calendario");
    expect(c.estado).toMatchObject({ paso: "calendario", error: null, pendiente: true });
    r.reintento.push(err("api-apagada"));
    await c.yaActive();
    expect(c.estado).toMatchObject({ paso: "calendario", error: { codigo: "api-apagada" } });
    await c.yaActive();
    expect(c.estado).toMatchObject({ paso: "listo", pendiente: false });
    expect(recargas()).toBe(1);
    expect(r.llamadas.filter((l) => l.startsWith("permiso"))).toHaveLength(1);
    expect(r.llamadas.filter((l) => l === "reintentar")).toHaveLength(2);
  });

  it("otra cuenta, llave perdida y llave inválida: cada una con su botón", async () => {
    const { c, r, sondeando } = montar();
    c.abrir();
    await c.empezar();
    r.errorLlave = err("llave-web");
    await c.buscar(false);
    expect(c.estado.error?.codigo).toBe("llave-web");
    expect(sondeando()).toBe(true);
    r.errorLlave = null;
    c.llavePerdida();
    expect(c.estado.error).toMatchObject({ codigo: "sin-llave", boton: { accion: "reabrir-llave" } });
    await c.accion("reabrir-llave");
    expect(c.estado).toMatchObject({ paso: "llave", error: null });
    r.llave = { nombre: "x" };
    await c.buscar(true);
    await c.yaActive();
    r.permiso.push(err("otra-cuenta", "client_user_mismatch"));
    await c.darPermiso();
    expect(c.estado.error).toMatchObject({ codigo: "otra-cuenta", boton: { accion: "dar-permiso" } });
    await c.accion("dar-permiso");
    expect(c.estado.paso).toBe("listo");
    expect(r.llamadas).toContain("buscar:true");
  });

  it("segunda cuenta: pide un nombre, lo normaliza y rechaza uno usado o inválido", async () => {
    const { c, r } = montar([cuenta("personal")]);
    c.abrir();
    expect(c.estado).toMatchObject({ etiqueta: "", pedirEtiqueta: true });
    await c.empezar();
    r.llave = { nombre: "x" };
    await c.buscar(false);
    await c.yaActive();
    await c.darPermiso();
    expect(c.estado.error?.codigo).toBe("etiqueta-invalida");
    c.ponerEtiqueta("Personal");
    await c.darPermiso();
    expect(c.estado.error?.codigo).toBe("etiqueta-existe");
    c.ponerEtiqueta(" Trabajo ");
    await c.darPermiso();
    expect(c.estado.paso).toBe("listo");
    expect(r.llamadas).toContain("permiso:trabajo:false");
  });

  it("reconectar (C-5.10) con la llave guardada: directo al permiso, misma etiqueta y reemplazar = true", async () => {
    const { c, r } = montar([cuenta("personal"), cuenta("Beta")]);
    c.abrir({ etiqueta: "Beta" });
    expect(c.estado).toMatchObject({ etiqueta: "Beta", pedirEtiqueta: false, reconectar: true });
    await c.empezar();
    expect(c.estado.paso).toBe("permiso");
    await c.darPermiso();
    expect(c.estado.paso).toBe("listo");
    expect(r.llamadas).toEqual(["red", "guardada:Beta", "permiso:Beta:true"]);
  });

  it("reconectar sin llave legible: pasos completos", async () => {
    const { c, r } = montar([cuenta("trabajo")]);
    r.guardada = false;
    c.abrir({ etiqueta: "trabajo" });
    await c.empezar();
    expect(c.estado.paso).toBe("llave");
    r.llave = { nombre: "x" };
    await c.buscar(false);
    await c.yaActive();
    await c.darPermiso();
    expect(r.llamadas).toContain("permiso:trabajo:true");
  });

  it("cerrar a mitad descarta lo que llegue después", async () => {
    const { c, r } = montar();
    c.abrir();
    await c.empezar();
    r.llave = { nombre: "x" };
    await c.buscar(false);
    await c.yaActive();
    let soltar: (v: CuentaConectada) => void = () => undefined;
    const puente = (c as unknown as { puente: PuenteConectar }).puente;
    puente.darPermiso = () => new Promise((ok) => { soltar = ok; });
    const p = c.darPermiso();
    expect(c.estado.ocupado).toBe("permiso");
    c.cancelarPermiso();
    c.cerrar();
    soltar(r.conectada);
    await p;
    expect(c.estado).toMatchObject({ abierto: false, paso: "inicio", cuenta: null });
    expect(r.llamadas.slice(-2)).toEqual(["cancelar", "olvidar"]);
  });
});
