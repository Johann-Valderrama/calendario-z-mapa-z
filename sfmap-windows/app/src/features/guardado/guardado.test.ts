import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SesionPagina, type Almacen, type Lienzo } from "../lienzo";
import { ErrorBiblioteca } from "../biblioteca";
import type { Documento } from "../modelo";
import { Guardado, type Puertas } from "./guardado";
import { causaDe, debeRecargar } from "./reglas";

const ID = "11111111-1111-4111-8111-111111111111";
const docCon = (...ids: string[]): Documento => ({ schemaVersion: 4, elements: ids.map((id) => ({ id, type: "shape" })) }) as unknown as Documento;
const idsDe = (d: Documento) => ((d as unknown as { elements: { id: string }[] }).elements ?? []).map((e) => e.id);

class LienzoFalso {
  doc: Documento = docCon();
  cargas: boolean[] = [];
  private oy: Record<string, Set<(a: unknown) => void>> = { documento: new Set(), pagina: new Set() };
  camara = { poner() {} };
  elementos: unknown[] = [];
  on(ev: string, f: (a: unknown) => void) { this.oy[ev]?.add(f); return () => this.oy[ev]?.delete(f); }
  cargarDocumento(d: Documento, op: { recarga?: boolean } = {}) { this.doc = d; this.cargas.push(!!op.recarga); for (const f of this.oy.pagina) f(!!op.recarga); }
  encuadrar() {}
  get documento() { return structuredClone(this.doc); }
  editar(...ids: string[]) { this.doc = docCon(...idsDe(this.doc), ...ids); for (const f of this.oy.documento) f(true); }
}

class DiscoFalso implements Almacen {
  paginas = new Map<string, { nombre: string; version: number; documento: Documento }>();
  guardados = 0;
  lento = false;
  private colgados: (() => void)[] = [];
  soloLectura = false;
  constructor() { this.paginas.set(ID, { nombre: "P", version: 1, documento: docCon("a") }); }
  async abrir(id: string) { const p = this.paginas.get(id)!; return { id, nombre: p.nombre, version: p.version, documento: structuredClone(p.documento) }; }
  async version(id: string) { return this.paginas.get(id)!.version; }
  async guardar(id: string, v: number, d: Documento) {
    if (this.lento) await new Promise<void>((ok) => this.colgados.push(ok));
    if (this.soloLectura) throw new ErrorBiblioteca("solo_lectura", "Modo solo lectura");
    const p = this.paginas.get(id)!;
    if (p.version !== v) throw new ErrorBiblioteca("conflicto", `El lienzo cambió; recárgalo antes de guardar (disco v${p.version}, editor v${v})`);
    this.guardados++;
    p.version = v + 1;
    p.documento = structuredClone(d);
    return p.version;
  }
  soltar() { for (const f of this.colgados.splice(0)) f(); }
  escribirFuera(...ids: string[]) { const p = this.paginas.get(ID)!; p.version++; p.documento = docCon(...ids); }
}

let lienzo: LienzoFalso, disco: DiscoFalso, sesion: SesionPagina, g: Guardado, dichos: string[], mano: boolean, editorCerrado: boolean[];

async function montar() {
  lienzo = new LienzoFalso();
  disco = new DiscoFalso();
  sesion = new SesionPagina(lienzo as unknown as Lienzo, disco);
  dichos = [];
  mano = false;
  editorCerrado = [];
  const p: Puertas = {
    leerVersion: (id) => disco.version(id),
    leerPagina: (id) => disco.abrir(id),
    decir: (t) => { dichos.push(t); },
    manoOcupada: () => mano,
    soloLectura: () => false,
    cerrarEditor: (x) => { editorCerrado.push(x); },
  };
  g = new Guardado(lienzo as unknown as Lienzo, sesion, p);
  await sesion.abrir(ID);
  await vi.advanceTimersByTimeAsync(0);
}

const ultimo = <T>(xs: T[]): T | undefined => xs[xs.length - 1];
const avanzar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const enDisco = () => idsDe(disco.paginas.get(ID)!.documento);

beforeEach(async () => { vi.useFakeTimers(); await montar(); });
afterEach(() => { g.destruir(); vi.useRealTimers(); });

describe("reglas", () => {
  it("debeRecargar: solo si subio, limpio, sin vuelo y con la mano quieta (Puente.swift:74-78)", () => {
    expect(debeRecargar(3, 2, false, false, false)).toBe(true);
    expect(debeRecargar(2, 2, false, false, false)).toBe(false);
    expect(debeRecargar(1, 2, false, false, false)).toBe(false);
    expect(debeRecargar(3, 2, true, false, false)).toBe(false);
    expect(debeRecargar(3, 2, false, true, false)).toBe(false);
    expect(debeRecargar(3, 2, false, false, true)).toBe(false);
    expect(debeRecargar(null, 2, false, false, false)).toBe(false);
  });
  it("el conflicto se explica sin jerga y dice como salir en Windows", () => {
    expect(causaDe(new ErrorBiblioteca("conflicto", "x (disco v3, editor v2)"))).toBe("el lienzo cambió en otro sitio; recárgalo con Ctrl+R antes de guardar");
    expect(causaDe(new ErrorBiblioteca("io", "disco lleno"))).toBe("disco lleno");
  });
});

describe("autoguardado (A-4.1 a 4.4)", () => {
  it("una edicion marca 'sin guardar' y guarda a los 0,6 s, no antes", async () => {
    lienzo.editar("b");
    expect(g.estado).toBe("pendiente");
    expect(ultimo(dichos)).toBe("sin guardar");
    await avanzar(599);
    expect(disco.guardados).toBe(0);
    await avanzar(1);
    expect(disco.guardados).toBe(1);
    expect(enDisco()).toEqual(["a", "b"]);
    expect(sesion.version).toBe(2);
    expect(sesion.sucio).toBe(false);
    expect(g.estado).toBe("guardado");
    expect(ultimo(dichos)).toBe("guardado");
  });

  it("el debounce se reprograma con cada edicion: tres ediciones seguidas = un guardado", async () => {
    lienzo.editar("b"); await avanzar(400);
    lienzo.editar("c"); await avanzar(400);
    lienzo.editar("d"); await avanzar(599);
    expect(disco.guardados).toBe(0);
    await avanzar(1);
    expect(disco.guardados).toBe(1);
    expect(enDisco()).toEqual(["a", "b", "c", "d"]);
  });

  it("'guardando…' solo si tarda mas de 0,4 s", async () => {
    disco.lento = true;
    lienzo.editar("b");
    await avanzar(600 + 399);
    expect(g.estado).toBe("pendiente");
    expect(dichos).not.toContain("guardando…");
    await avanzar(1);
    expect(g.estado).toBe("guardando");
    expect(ultimo(dichos)).toBe("guardando…");
    disco.soltar();
    await avanzar(0);
    expect(g.estado).toBe("guardado");
  });

  it("editar mientras el guardado vuela: al aterrizar se vuelve a guardar y nunca se marca guardado lo que no salio", async () => {
    disco.lento = true;
    lienzo.editar("b");
    await avanzar(600);
    expect(g.enVuelo).toBe(true);
    lienzo.editar("c");
    disco.soltar();
    await avanzar(0);
    expect(enDisco()).toEqual(["a", "b"]);
    expect(sesion.sucio).toBe(true);
    expect(g.estado).not.toBe("guardado");
    disco.soltar();
    await avanzar(0);
    expect(enDisco()).toEqual(["a", "b", "c"]);
    expect(disco.guardados).toBe(2);
    expect(sesion.sucio).toBe(false);
    expect(g.estado).toBe("guardado");
  });

  it("Ctrl+S guarda de inmediato, sin esperar el debounce; sin cambios no escribe", async () => {
    await g.guardarAhora();
    expect(disco.guardados).toBe(0);
    lienzo.editar("b");
    const ok = g.guardarAhora();
    await avanzar(0);
    expect(await ok).toBe(true);
    expect(disco.guardados).toBe(1);
    await avanzar(1000);
    expect(disco.guardados).toBe(1);
  });

  it("error de guardado: estado rojo '⚠︎ no guardó: <causa>' y sucio sigue true", async () => {
    disco.escribirFuera("x");
    lienzo.editar("b");
    await avanzar(600);
    expect(g.estado).toBe("error");
    expect(ultimo(dichos)).toBe("⚠︎ no guardó: el lienzo cambió en otro sitio; recárgalo con Ctrl+R antes de guardar");
    expect(sesion.sucio).toBe(true);
  });

  it("solo lectura nunca guarda: 'sin guardar (solo lectura)' (main.swift:1522)", async () => {
    disco.soloLectura = true;
    lienzo.editar("b");
    await avanzar(600);
    expect(ultimo(dichos)).toBe("sin guardar (solo lectura)");
    expect(sesion.sucio).toBe(false);
    expect(disco.paginas.get(ID)!.version).toBe(1);
  });
});

describe("dos escritores: el CAS nunca pisa (B-1.9, A-4.6)", () => {
  it("conflicto: el disco conserva lo del otro, la app conserva lo suyo y el sondeo NO lo pisa mientras este sucio", async () => {
    lienzo.editar("mio");
    disco.escribirFuera("ajeno");
    await avanzar(600);
    expect(g.estado).toBe("error");
    expect(enDisco()).toEqual(["ajeno"]);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio"]);
    await avanzar(8000);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio"]);
    expect(enDisco()).toEqual(["ajeno"]);
    lienzo.editar("mio2");
    await avanzar(600);
    expect(enDisco()).toEqual(["ajeno"]);
    expect(g.estado).toBe("error");
    expect(await g.recargar()).toBe(true);
    await avanzar(0);
    expect(idsDe(lienzo.doc)).toEqual(["ajeno"]);
    expect(sesion.version).toBe(2);
    expect(sesion.sucio).toBe(false);
    expect(g.estado).toBe("guardado");
    lienzo.editar("despues");
    await avanzar(600);
    expect(enDisco()).toEqual(["ajeno", "despues"]);
    expect(disco.paginas.get(ID)!.version).toBe(3);
  });

  it("recargarTrasChoqueDelAgente: con la sesion sucia tras el choque recarga si lo de la persona sigue igual", async () => {
    lienzo.editar("mio");
    disco.escribirFuera("ajeno");
    await avanzar(600);
    expect(g.estado).toBe("error");
    expect(sesion.sucio).toBe(true);
    expect(await g.recargarTrasChoqueDelAgente(() => true)).toBe(true);
    expect(idsDe(lienzo.doc)).toEqual(["ajeno"]);
    expect(sesion.version).toBe(2);
    expect(sesion.sucio).toBe(false);
    expect(g.estado).toBe("guardado");
  });

  it("recargarTrasChoqueDelAgente: una edicion hecha durante la espera del vuelo no se descarta", async () => {
    disco.lento = true;
    lienzo.editar("mio");
    await avanzar(600);
    expect(g.enVuelo).toBe(true);
    const antes = idsDe(lienzo.doc).join();
    const r = g.recargarTrasChoqueDelAgente(() => idsDe(lienzo.doc).join() === antes);
    lienzo.editar("durante");
    disco.lento = false;
    disco.soltar();
    expect(await r).toBe(false);
    await avanzar(600);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio", "durante"]);
    expect(lienzo.cargas.filter(Boolean)).toEqual([]);
  });

  it("recargarTrasChoqueDelAgente: una edicion hecha durante la lectura de la pagina no se descarta", async () => {
    lienzo.editar("mio");
    disco.escribirFuera("ajeno");
    await avanzar(600);
    const antes = idsDe(lienzo.doc).join();
    const leer = disco.abrir.bind(disco);
    disco.abrir = async (id: string) => { const p = await leer(id); lienzo.editar("durante"); return p; };
    expect(await g.recargarTrasChoqueDelAgente(() => idsDe(lienzo.doc).join() === antes)).toBe(false);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio", "durante"]);
  });

  it("recargarTrasChoqueDelAgente: si la persona abre el editor de texto durante la lectura de la pagina, no descarta ni cierra el editor", async () => {
    lienzo.editar("mio");
    disco.escribirFuera("ajeno");
    await avanzar(600);
    const leer = disco.abrir.bind(disco);
    disco.abrir = async (id: string) => { const p = await leer(id); mano = true; return p; };
    expect(await g.recargarTrasChoqueDelAgente(() => true)).toBe(false);
    expect(editorCerrado).toEqual([]);
    expect(lienzo.cargas.filter(Boolean)).toEqual([]);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio"]);
  });

  it("recargarTrasChoqueDelAgente: si la persona empieza un gesto durante la espera del vuelo, no descarta ni cierra el editor", async () => {
    disco.lento = true;
    lienzo.editar("mio");
    await avanzar(600);
    expect(g.enVuelo).toBe(true);
    const r = g.recargarTrasChoqueDelAgente(() => true);
    mano = true;
    disco.lento = false;
    disco.soltar();
    expect(await r).toBe(false);
    expect(editorCerrado).toEqual([]);
    expect(lienzo.cargas.filter(Boolean)).toEqual([]);
  });

  it("sondeo: limpia y quieta, se pone al dia sola a los 4 s conservando el deshacer (recarga)", async () => {
    disco.escribirFuera("ajeno");
    await avanzar(3999);
    expect(idsDe(lienzo.doc)).toEqual(["a"]);
    await avanzar(1);
    expect(idsDe(lienzo.doc)).toEqual(["ajeno"]);
    expect(ultimo(lienzo.cargas)).toBe(true);
    expect(sesion.version).toBe(2);
    expect(dichos).toContain("cambió en otro sitio · recargando…");
  });

  it("sondeo: con la mano ocupada (raton, gesto, editor) no recarga; al soltar si", async () => {
    disco.escribirFuera("ajeno");
    mano = true;
    await avanzar(8000);
    expect(idsDe(lienzo.doc)).toEqual(["a"]);
    mano = false;
    await avanzar(4000);
    expect(idsDe(lienzo.doc)).toEqual(["ajeno"]);
  });

  it("sondeo: con un guardado en vuelo no recarga (su propia escritura no es 'otro escritor')", async () => {
    disco.lento = true;
    lienzo.editar("b");
    await avanzar(600);
    await avanzar(4000);
    expect(lienzo.cargas.filter(Boolean)).toHaveLength(0);
    disco.soltar();
    await avanzar(0);
    await avanzar(4000);
    expect(lienzo.cargas.filter(Boolean)).toHaveLength(0);
    expect(enDisco()).toEqual(["a", "b"]);
  });

  it("carrera: si se edita mientras el sondeo lee la pagina, no se carga lo de disco encima del cambio", async () => {
    disco.escribirFuera("ajeno");
    const abrir = disco.abrir.bind(disco);
    disco.abrir = async (id: string) => { const p = await abrir(id); lienzo.editar("mio"); return p; };
    await avanzar(4000);
    expect(idsDe(lienzo.doc)).toEqual(["a", "mio"]);
    await avanzar(600);
    expect(g.estado).toBe("error");
    expect(enDisco()).toEqual(["ajeno"]);
  });
});

describe("cierre con espera (A-1.5)", () => {
  it("cerrar antes del debounce: cierra el editor guardando y espera a que el cambio este en disco", async () => {
    lienzo.editar("b");
    const ok = g.cerrar();
    await avanzar(0);
    expect(await ok).toBe(true);
    expect(editorCerrado).toEqual([true]);
    expect(enDisco()).toEqual(["a", "b"]);
  });

  it("cerrar con un guardado lento espera a que aterrice; con el disco colgado se rinde al tope", async () => {
    disco.lento = true;
    lienzo.editar("b");
    const ok = g.cerrar(10_000);
    await avanzar(2000);
    disco.soltar();
    await avanzar(0);
    expect(await ok).toBe(true);
    expect(enDisco()).toEqual(["a", "b"]);

    lienzo.editar("c");
    const colgado = g.cerrar(10_000);
    await avanzar(10_000);
    expect(await colgado).toBe(false);
    disco.soltar();
  });

  it("sin nada pendiente el cierre no espera", async () => {
    const ok = g.cerrar();
    await avanzar(0);
    expect(await ok).toBe(true);
    expect(disco.guardados).toBe(0);
  });
});
