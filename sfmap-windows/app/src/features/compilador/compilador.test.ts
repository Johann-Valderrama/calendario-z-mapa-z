import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => { throw new Error("sin Tauri en las pruebas"); } }));

const { Compilador, leerRespuesta, mensajeResultado, regionesDe, rutaRegion, VARIABLE_BASE, VARIABLE_TOKEN } = await import("./index");
type Transporte = import("./index").Transporte;
type PuertasCompilador = import("./index").PuertasCompilador;

const TOKEN = "tok-falso-6e-9f3a7c1d";
const PAGINA = "22222222-2222-4222-8222-222222222222";
const ROTULO = "%APPDATA%\\sfmap\\env";

interface Elemento { id: string; text?: string; origin?: { region?: string; pinned?: boolean } }
interface Nodo { id: string; text: string }

function documentoInicial() {
  return {
    schemaVersion: 4,
    elements: [
      { id: "a", text: "A fijada a mano", x: 10, origin: { region: "r1", pinned: true } },
      { id: "b", text: "B vieja", origin: { region: "r1" } },
      { id: "c", text: "C se va", origin: { region: "r1" } },
      { id: "m", text: "dibujada a mano" },
    ],
    regions: [{ id: "r1", version: 3, spec: { nodes: [{ id: "a", text: "A del spec" }, { id: "b", text: "B nueva" }, { id: "d", text: "D nueva" }] } }],
  };
}

interface Pedido { metodo: string; url: string; autorizacion: string | undefined; tipo: string | undefined; cuerpo: string }

class ServidorFalso {
  pedidos: Pedido[] = [];
  paginas = new Map<string, { page_elements: ReturnType<typeof documentoInicial>; agent_version: number }>();
  responder: ((p: Pedido) => [number, string] | null) | null = null;
  private srv: Server = createServer((req, res) => void this.atender(req).then(([s, t]) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(t); }));
  base = "";

  async arrancar(): Promise<void> {
    await new Promise<void>((ok) => this.srv.listen(0, "127.0.0.1", ok));
    this.base = `http://127.0.0.1:${(this.srv.address() as AddressInfo).port}`;
  }
  parar(): Promise<void> { return new Promise((ok) => this.srv.close(() => ok())); }

  private async atender(req: IncomingMessage): Promise<[number, string]> {
    let cuerpo = "";
    for await (const t of req) cuerpo += t;
    const p: Pedido = { metodo: req.method ?? "", url: req.url ?? "", autorizacion: req.headers.authorization, tipo: req.headers["content-type"], cuerpo };
    this.pedidos.push(p);
    const propia = this.responder?.(p);
    if (propia) return propia;
    const lectura = /^\/rest\/v1\/draw\?page_id=eq\.([^&]+)&select=page_elements$/.exec(p.url);
    if (p.metodo === "GET" && lectura) {
      const f = this.paginas.get(lectura[1]);
      return [200, JSON.stringify(f ? [{ page_elements: f.page_elements }] : [])];
    }
    const compila = /^\/api\/canvas\/pages\/([^/]+)\/region$/.exec(p.url);
    if (p.metodo === "POST" && compila) {
      if (p.autorizacion !== `Bearer ${TOKEN}`) return [401, JSON.stringify({ ok: false, error: "no autorizado" })];
      return [200, JSON.stringify(this.reconciliar(compila[1], JSON.parse(cuerpo)))];
    }
    return [404, "{}"];
  }

  private reconciliar(id: string, pedido: { spec: { nodes: Nodo[] }; regionId: string; theme: string }) {
    const f = this.paginas.get(id)!;
    const els = f.page_elements.elements as Elemento[];
    const nodos = pedido.spec.nodes;
    const diff = { added: 0, updated: 0, removed: 0, pinned: 0 };
    const fuera: Elemento[] = [];
    for (const e of els) {
      if (e.origin?.region !== pedido.regionId) { fuera.push(e); continue; }
      if (e.origin.pinned) { fuera.push(e); diff.pinned++; continue; }
      const n = nodos.find((x) => x.id === e.id);
      if (n) { fuera.push({ id: e.id, text: n.text, origin: { region: pedido.regionId } }); diff.updated++; } else diff.removed++;
    }
    for (const n of nodos) {
      if (els.some((e) => e.id === n.id)) continue;
      fuera.push({ id: n.id, text: n.text, origin: { region: pedido.regionId } });
      diff.added++;
    }
    f.page_elements = { ...f.page_elements, elements: fuera as never };
    f.agent_version++;
    return { ok: true, diff };
  }
}

function transporteHttp(base: string, token: string | null): Transporte {
  return async (id, cuerpo) => {
    if (!token) throw { codigo: "sin_token", mensaje: ROTULO };
    let r: Response;
    try {
      r = await fetch(`${base}${rutaRegion(id)}`, {
        method: "POST", body: cuerpo, signal: AbortSignal.timeout(40_000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
    } catch { throw { codigo: "no_responde", mensaje: base }; }
    return { status: r.status, cuerpo: (await r.text()).split(token).join("***") };
  };
}

let srv: ServidorFalso;
let dichos: [string, boolean][];
let boton: (() => void) | null;
let llamadasBoton: number;
let abiertos: unknown[];

function crear(over: Partial<PuertasCompilador> = {}, token: string | null = TOKEN) {
  const c: InstanceType<typeof Compilador> = new Compilador({
    transporte: transporteHttp(srv.base, token),
    esLocal: () => false,
    soloLectura: async () => false,
    tema: () => "claro",
    decir: (t, e) => { dichos.push([t, e]); },
    reabrir: async (id) => {
      const filas = await (await fetch(`${srv.base}/rest/v1/draw?page_id=eq.${id}&select=page_elements`)).json() as { page_elements: unknown }[];
      abiertos.push(filas[0].page_elements);
      c.alAbrir(id, filas[0].page_elements);
    },
    ponerBoton: (f) => { boton = f; llamadasBoton++; },
    ...over,
  });
  return c;
}

beforeEach(async () => {
  srv = new ServidorFalso();
  await srv.arrancar();
  srv.paginas.set(PAGINA, { page_elements: documentoInicial(), agent_version: 7 });
  dichos = []; boton = null; llamadasBoton = 0; abiertos = [];
});
afterEach(async () => { await srv.parar().catch(() => undefined); });

describe("recompilar contra un servidor falso con el contrato del original (A-4.15, main.swift:1937-1953, Compilador.swift)", () => {
  it("POST a <base>/api/canvas/pages/<id>/region con Bearer, JSON {spec, regionId, theme}; solo cambian los no fijados", async () => {
    const consola = vi.spyOn(console, "log");
    const c = crear();
    c.alAbrir(PAGINA, documentoInicial());
    expect(boton).toBeTypeOf("function");
    await c.recompilar();

    const post = srv.pedidos.find((p) => p.metodo === "POST")!;
    expect(post.url).toBe(`/api/canvas/pages/${PAGINA}/region`);
    expect(post.autorizacion).toBe(`Bearer ${TOKEN}`);
    expect(post.tipo).toBe("application/json");
    expect(JSON.parse(post.cuerpo)).toEqual({ spec: documentoInicial().regions[0].spec, regionId: "r1", theme: "claro" });

    expect(dichos).toEqual([["recompilando r1…", false], ["recompilado · +1 ~1 −1 · 1 fijados intactos", false]]);
    const doc = abiertos[0] as { elements: Elemento[]; regions: unknown };
    const antes = documentoInicial().elements;
    expect(doc.elements.find((e) => e.id === "a")).toEqual(antes[0]);
    expect(doc.elements.find((e) => e.id === "m")).toEqual(antes[3]);
    expect(doc.elements.find((e) => e.id === "b")?.text).toBe("B nueva");
    expect(doc.elements.find((e) => e.id === "c")).toBeUndefined();
    expect(doc.elements.find((e) => e.id === "d")?.text).toBe("D nueva");
    expect(doc.regions).toEqual(documentoInicial().regions);
    expect(boton).toBeTypeOf("function");

    const salidas = [...dichos.map((d) => d[0]), ...consola.mock.calls.flat().map(String)].join("\n");
    expect(salidas).not.toContain(TOKEN);
    consola.mockRestore();
  });

  it("solo lectura no llama al servidor: 'solo lectura · no se recompiló'", async () => {
    const c = crear({ soloLectura: async () => true });
    c.alAbrir(PAGINA, documentoInicial());
    await c.recompilar();
    expect(dichos).toEqual([["solo lectura · no se recompiló", false]]);
    expect(srv.pedidos).toHaveLength(0);
  });

  it("con el servidor apagado el aviso dice dónde no responde y qué variable apunta a otra dirección", async () => {
    await srv.parar();
    const c = crear();
    c.alAbrir(PAGINA, documentoInicial());
    await c.recompilar();
    const [texto, error] = dichos[1];
    expect(error).toBe(true);
    expect(texto).toBe(`⚠︎ el servicio de compilación no responde en ${srv.base}: arranca ahí el servicio de compilación externo (no incluido) o define ${VARIABLE_BASE} con su dirección y vuelve a abrir Mapa Z`);
    expect(texto).not.toContain(TOKEN);
  });

  it("sin token no sale ninguna petición y el aviso dice qué variable escribir y en qué archivo", async () => {
    const c = crear({}, null);
    c.alAbrir(PAGINA, documentoInicial());
    await c.recompilar();
    expect(srv.pedidos).toHaveLength(0);
    expect(dichos[1]).toEqual([`⚠︎ falta el token del servicio de compilación: escribe ${VARIABLE_TOKEN}=<token> en ${ROTULO} y vuelve a abrir Mapa Z`, true]);
  });

  it("un rechazo del servidor sale con su código y su cuerpo, sin el token aunque el servidor lo repita", async () => {
    srv.responder = (p) => (p.metodo === "POST" ? [500, `fallo con ${p.autorizacion} ${"x".repeat(300)}`] : null);
    const c = crear();
    c.alAbrir(PAGINA, documentoInicial());
    await c.recompilar();
    const [texto, error] = dichos[1];
    expect(error).toBe(true);
    expect(texto.startsWith("⚠︎ el compilador devolvió 500: fallo con Bearer ***")).toBe(true);
    expect(Array.from(texto.slice("⚠︎ el compilador devolvió 500: ".length))).toHaveLength(180);
    expect(texto).not.toContain(TOKEN);
    expect(abiertos).toHaveLength(0);
  });

  it("ok:false muestra el error del servidor, o 'el compilador rechazó la petición' si no trae uno", async () => {
    srv.responder = (p) => (p.metodo === "POST" ? [200, JSON.stringify({ ok: false, error: "spec inválido" })] : null);
    const c = crear();
    c.alAbrir(PAGINA, documentoInicial());
    await c.recompilar();
    srv.responder = (p) => (p.metodo === "POST" ? [200, JSON.stringify({ ok: false })] : null);
    await c.recompilar();
    expect(dichos.filter((d) => d[1])).toEqual([["⚠︎ spec inválido", true], ["⚠︎ el compilador rechazó la petición", true]]);
  });
});

describe("el botón Recompilar solo con región compilada y nube no local (main.swift:1477-1481, BarraEstado.swift:80-82)", () => {
  it("nube + regiones = botón; local, sin regiones o sin página = sin botón", () => {
    const nube = crear();
    nube.alAbrir(PAGINA, documentoInicial());
    expect(boton).toBeTypeOf("function");
    nube.alAbrir(PAGINA, { schemaVersion: 4, elements: [] });
    expect(boton).toBeNull();
    nube.alAbrir(null, documentoInicial());
    expect(boton).toBeNull();
    const local = crear({ esLocal: () => true });
    local.alAbrir(PAGINA, documentoInicial());
    expect(boton).toBeNull();
    expect(local.regiones).toEqual([]);
    expect(llamadasBoton).toBe(4);
  });

  it("pulsar el botón recompila la primera región", async () => {
    const c = crear();
    c.alAbrir(PAGINA, documentoInicial());
    boton!();
    await vi.waitFor(() => expect(abiertos).toHaveLength(1));
    expect(dichos[1][0]).toBe("recompilado · +1 ~1 −1 · 1 fijados intactos");
  });
});

describe("lectura como el original (Compilador.swift regiones() y recompilar(), Json.swift num)", () => {
  it("regiones: id texto y spec presente; version numérica o en cadena, si no 0", () => {
    expect(regionesDe({ regions: [
      { id: "r1", spec: { a: 1 }, version: 2 }, { id: "r2", spec: null, version: "5" }, { id: 3, spec: {} }, { id: "r4" }, { id: "r5", spec: [], version: "x" },
    ] })).toEqual([{ id: "r1", spec: { a: 1 }, version: 2 }, { id: "r2", spec: null, version: 5 }, { id: "r5", spec: [], version: 0 }]);
    expect(regionesDe({ regions: {} })).toEqual([]);
    expect(regionesDe(null)).toEqual([]);
  });

  it("llaves alternativas del resumen, cifras en cadena, truncado y sin 'fijados' cuando es 0", () => {
    const r = (o: unknown) => leerRespuesta({ status: 200, cuerpo: JSON.stringify(o) });
    expect(r({ ok: true, resumen: { agregados: 2, actualizados: "3", quitados: 1.9, fijados: 0 } })).toEqual({ agregados: 2, actualizados: 3, quitados: 1, fijados: 0 });
    expect(r({ ok: true, diff: { added: "x", agregados: 4 } })).toEqual({ agregados: 4, actualizados: 0, quitados: 0, fijados: 0 });
    expect(r({ ok: true, diff: null, resumen: { added: 9 } })).toEqual({ agregados: 0, actualizados: 0, quitados: 0, fijados: 0 });
    expect(r({ ok: true })).toEqual({ agregados: 0, actualizados: 0, quitados: 0, fijados: 0 });
    expect(mensajeResultado({ agregados: 1, actualizados: 2, quitados: 3, fijados: 0 })).toBe("recompilado · +1 ~2 −3");
    expect(() => r({ ok: "true" })).toThrow("el compilador rechazó la petición");
    expect(() => leerRespuesta({ status: 200, cuerpo: "<html>" })).toThrow("No se han podido leer los datos");
  });

  it("el cuerpo de un rechazo se corta en 180 caracteres visibles, como prefix(180) de Swift", () => {
    const grafema = "👍🏽";
    let texto = "";
    try { leerRespuesta({ status: 502, cuerpo: grafema.repeat(200) }); } catch (e) { texto = (e as Error).message; }
    expect(texto).toBe(`el compilador devolvió 502: ${grafema.repeat(180)}`);
  });
});
