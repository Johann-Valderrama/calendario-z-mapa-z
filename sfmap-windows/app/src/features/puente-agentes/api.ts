import { borrar as borrarDeLaMano } from "../edicion";
import type { Documento, Elemento, Json, Medidor } from "../modelo";
import { reencaminarAfectados, rutear } from "../ruteo-conector";
import { decodificar, paginar } from "./cursor";
import { planear, rechazoDe, resueltoDeCambio, type Cambio, type Escritor, type Plan } from "./cambiar";
import {
  abrirVacio, ambiguo, appCerrada, cambioCrear, cambioMalo, cambioMapas, claveReusada, cambioLeer, cambioSeleccion, carpetaNoExiste, comoRespuesta, elementoNoExisteAbrir,
  elementoNoExisteCambiar, elementoNoExisteCrear, ErrorApi, errorInterno, escrituraCruzada, idRepetido, inciertoNube, invalido, limitePeticiones, mapaNoExiste, noCambiable, nubeIncompleta, ocupado,
  rechazoRemoto, sinMapaAbierto, soloLectura, type Herramienta, type Motivo,
} from "./errores";
import { colorDe, nombresDe, revisarEstilo } from "./estilo";
import { fabricar, familiaInicialDe, idsDerivados, resueltoDe, tipoDocDe, type ImagenLista, type Pedido } from "./fabricar";
import { analizarImagen, esFallo, svgParaDibujar, type Natural } from "./imagen";
import { acotado, corto, resumen, textoVisible } from "./resumen";
import { esHerramienta, validar, VERSION_CONTRATO } from "./validar";

export interface ResumenMapa { id: string; nombre: string; carpeta: string | null }
export interface CarpetaMapa { id: string; nombre: string; madre: string | null }
export interface PaginaLeida { id: string; nombre: string; version: number; documento: Documento }
export interface Camara { x: number; y: number; zoom: number }
export interface Vista { pagina?: string; centrar?: string; enfocar?: string; zoom?: number }
export type FalloGuardado = "conflicto" | "solo_lectura" | "rechazo" | "limite" | "incierto" | "otro";

export interface Ventana {
  arrancado(): boolean;
  esperarArranque(ms: number): Promise<boolean>;
  modo(): "local" | "nube" | "incompleta";
  rutas(): Promise<{ aislada: boolean; soloLectura: boolean }>;
  abierta(): { id: string; nombre: string; version: number; sucio: boolean } | null;
  elementos(): readonly Elemento[];
  seleccion(): ReadonlySet<string>;
  ocupacion(cambiaDeMapa: boolean, crear: boolean): Motivo | null;
  listar(): Promise<{ paginas: ResumenMapa[]; carpetas: CarpetaMapa[] }>;
  leerPagina(id: string): Promise<PaginaLeida>;
  guardarPagina(id: string, version: number, doc: Documento): Promise<number>;
  falloDe(e: unknown): { tipo: FalloGuardado; aviso: string; reintentarEnS?: number };
  simular(v: Vista, cambia: PaginaLeida | null): { camara: Camara; seleccion: string[] };
  abrirEnVentana(id: string): Promise<boolean>;
  aplicarVista(v: Vista): void;
  camara(): Camara;
  agregarEnVentana(nuevos: Elemento[]): void;
  quitarEnVentana(ids: ReadonlySet<string>): void;
  reemplazarEnVentana(nuevos: Elemento[]): void;
  borrarEnVentana(ids: ReadonlySet<string>): void;
  escritor: Escritor;
  guardarVentana(): Promise<unknown | null>;
  recargarTrasChoque(sigueIgual: () => boolean): Promise<void>;
  zSiguiente(): number;
  medidor: Medidor;
  dormir(ms: number): Promise<void>;
  rasterizarSvg(svg: string, natural: Natural): Promise<string>;
  foto(els: readonly Elemento[], marco: Marco | null, ladoMax: number, oscuro: boolean): Promise<Foto | null>;
}

export interface Marco { x: number; y: number; width: number; height: number }
export interface Foto { datos: string; marco: Marco; ancho: number; alto: number; escala: number }

export interface Ctx { cliente: string; fase: "validar" | "ejecutar"; clave?: string; semilla?: string }

type Args = Record<string, unknown>;
type Respuesta = Record<string, unknown>;

const ESPERA_ARRANQUE_MS = 20_000;
const ESPERA_OCUPADO_MS = 3_000;
const PASO_OCUPADO_MS = 100;
const LIMITE = 50;

const coleccion = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const minusculas = (s: string) => s.toLocaleLowerCase();

function elementosDe(doc: Documento): Elemento[] {
  return Array.isArray(doc.elements) ? (doc.elements as Elemento[]) : [];
}

function huella(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

const canonico = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
const ajenosDe = (els: readonly Elemento[], propios: ReadonlySet<string>) => canonico(els.filter((e) => !propios.has(String(e.id))));

function valorEn(raiz: unknown, camino: string): unknown {
  let v: unknown = raiz;
  for (const parte of camino.split(/[.[\]]+/).filter(Boolean)) v = (v as Record<string, unknown> | undefined)?.[parte];
  return v;
}

const zSiguienteDe = (els: readonly Elemento[]) => els.reduce((m, e) => Math.max(m, typeof e.zIndex === "number" ? e.zIndex : 0), 0) + 1;

export class ApiPuente {
  constructor(private v: Ventana) {}

  async atender(h: unknown, args: unknown, ctx: Ctx): Promise<Respuesta> {
    if (!esHerramienta(h)) return comoRespuesta(errorInterno("sfmap_estado", "Herramienta desconocida."));
    try {
      if (ctx.fase === "validar") {
        if (this.v.modo() === "incompleta") return comoRespuesta(nubeIncompleta(h));
        const e = validar(h, args) ?? this.validarMas(h, args as Args);
        return e ? comoRespuesta(e) : { ok: {} };
      }
      return { ok: await this.ejecutar(h, (args ?? {}) as Args, ctx) };
    } catch (e) {
      if (e instanceof ErrorApi) return comoRespuesta(e);
      const f = this.v.falloDe(e);
      if (f.tipo === "limite") return comoRespuesta(limitePeticiones(h, f.reintentarEnS ?? 30));
      if (f.tipo === "rechazo") return comoRespuesta(rechazoRemoto(f.aviso, h));
      console.warn("[sfmap-puente]", e);
      return comoRespuesta(errorInterno(h, "Mapa Z falló al atender la llamada."));
    }
  }

  private validarMas(h: Herramienta, a: Args): ErrorApi | null {
    if (h === "sfmap_abrir" && a.pagina === undefined && a.centrar === undefined && a.enfocar === undefined) return abrirVacio();
    if (h === "sfmap_crear") {
      const vistos = new Set<string>();
      const els = a.elementos as Pedido[];
      for (let i = 0; i < els.length; i++) {
        const p = els[i];
        if (p.estilo !== undefined) {
          const mal = revisarEstilo(p.estilo, tipoDocDe(p), `elementos[${i}].estilo`, familiaInicialDe(p));
          if (mal) return invalido(h, mal.campo, valorEn(a, mal.campo), mal.esperado);
        }
        if (p.tipo === "imagen") {
          const r = analizarImagen(p, `elementos[${i}]`);
          if (esFallo(r)) return invalido(h, r.campo, r.recibido ?? valorEn(a, r.campo), r.esperado);
        }
        if (p.tipo === "tinta" && p.color !== undefined && colorDe(p.color, "trazo") === undefined) {
          return invalido(h, `elementos[${i}].color`, p.color, `un nombre de la paleta (${nombresDe("trazo").join(", ")}) o un color #rrggbb`);
        }
        const r = p.ref;
        if (r === undefined) continue;
        if (vistos.has(r)) return invalido(h, `elementos[${i}].ref`, r, "un ref que no se repita en la llamada");
        vistos.add(r);
      }
    }
    if (h === "sfmap_cambiar") {
      const vistos = new Set<string>();
      const cambios = a.cambios as Cambio[];
      for (let i = 0; i < cambios.length; i++) {
        const c = cambios[i];
        if (vistos.has(c.id)) return cambioMalo(`cambios[${i}].id`, `cambios[${i}].id repite un id de la llamada.`);
        vistos.add(c.id);
        if (Object.keys(c).length === 1) return cambioMalo(`cambios[${i}]`, `cambios[${i}] no trae nada que cambiar.`);
      }
    }
    if (h === "sfmap_borrar") {
      const ids = a.ids as string[];
      const i = ids.findIndex((x, n) => ids.indexOf(x) !== n);
      if (i >= 0) return idRepetido(`ids[${i}]`);
    }
    for (const campo of ["cursor"]) {
      if (typeof a[campo] === "string" && !decodificar(a[campo] as string, h)) return invalido(h, campo, a[campo], "un siguiente_cursor que dio esta misma herramienta");
    }
    return null;
  }

  private async ejecutar(h: Herramienta, a: Args, ctx: Ctx): Promise<Respuesta> {
    if (h !== "sfmap_estado") {
      if (!this.v.arrancado() && !(await this.v.esperarArranque(ESPERA_ARRANQUE_MS))) throw appCerrada(h);
    }
    if (this.v.modo() === "incompleta") throw nubeIncompleta(h);
    switch (h) {
      case "sfmap_estado": return this.estado();
      case "sfmap_mapas": return this.mapas(a);
      case "sfmap_leer": return this.leer(a);
      case "sfmap_seleccion": return this.seleccionada(a);
      case "sfmap_abrir": return this.abrir(a);
      case "sfmap_crear": return this.crear(a, ctx);
      case "sfmap_cambiar": return this.cambiar(a);
      case "sfmap_borrar": return this.borrar(a);
      case "sfmap_ver": return this.ver(a);
    }
  }

  private async ver(a: Args): Promise<Respuesta> {
    const h = "sfmap_ver";
    if (a.seccion !== undefined && a.marco !== undefined) throw invalido(h, "marco", a.marco, "seccion o marco, no los dos");
    const m = await this.contenido(h, a.pagina);
    let marco = (a.marco as Marco | undefined) ?? null;
    if (typeof a.seccion === "string") {
      const s = m.els.find((e) => String(e.id) === a.seccion && e.type === "frame");
      if (!s) throw invalido(h, "seccion", a.seccion, "el id de una sección (frame) de ese mapa; búscalo con sfmap_leer y tipos [\"frame\"]");
      marco = { x: Number(s.x) - 20, y: Number(s.y) - 20, width: Number(s.width) + 40, height: Number(s.height) + 40 };
    }
    const f = await this.v.foto(m.els, marco, typeof a.lado_max === "number" ? a.lado_max : 1200, a.tema === "oscuro");
    if (!f) throw invalido(h, "pagina", m.id, "un mapa con al menos un elemento, o un `marco`");
    return {
      pagina: { id: m.id, nombre: m.nombre, version: m.version, abierta: m.abierta, cambios_sin_guardar: m.sucio },
      marco: f.marco, ancho: f.ancho, alto: f.alto, escala: f.escala,
      imagen: { mime: "image/png", datos: f.datos }, contenido_no_confiable: true,
    };
  }

  private async estado(): Promise<Respuesta> {
    const r = await this.v.rutas();
    const ab = this.v.abierta();
    return {
      version_contrato: VERSION_CONTRATO,
      listo: this.v.arrancado(),
      biblioteca: { modo: this.v.modo() === "nube" ? "nube" : "local", aislada: r.aislada, solo_lectura: r.soloLectura },
      abierto: ab ? { id: ab.id, nombre: ab.nombre, version: ab.version, cambios_sin_guardar: ab.sucio } : null,
      contenido_no_confiable: true,
    };
  }

  private async resolverMapa(h: Herramienta, valor: string): Promise<ResumenMapa> {
    const { paginas, carpetas } = await this.v.listar();
    const porId = paginas.find((p) => p.id === valor);
    if (porId) return porId;
    const iguales = paginas.filter((p) => p.nombre === valor);
    if (iguales.length === 1) return iguales[0];
    if (iguales.length > 1) {
      throw ambiguo(h, iguales.map((p) => ({ id: p.id, nombre: p.nombre, carpeta: this.carpetaDe(p.carpeta, carpetas) })));
    }
    throw mapaNoExiste(h);
  }

  private carpetaDe(id: string | null, carpetas: CarpetaMapa[]): { id: string; nombre: string } | null {
    const c = id === null ? undefined : carpetas.find((x) => x.id === id);
    return c ? { id: c.id, nombre: c.nombre } : null;
  }

  private limite(a: Args): number { return typeof a.limite === "number" ? a.limite : LIMITE; }

  private async mapas(a: Args): Promise<Respuesta> {
    const { paginas, carpetas } = await this.v.listar();
    let carpeta: string | null = null;
    if (typeof a.carpeta === "string") {
      const porId = carpetas.find((c) => c.id === a.carpeta);
      const iguales = porId ? [porId] : carpetas.filter((c) => c.nombre === a.carpeta);
      if (iguales.length === 0) throw carpetaNoExiste(carpetas.map((c) => ({ id: c.id, nombre: c.nombre })));
      if (iguales.length > 1) throw ambiguo("sfmap_mapas", iguales.map((c) => ({ id: c.id, nombre: c.nombre, carpeta: this.carpetaDe(c.madre, carpetas) })));
      carpeta = iguales[0].id;
    }
    const texto = typeof a.texto === "string" ? minusculas(a.texto) : null;
    const abierto = this.v.abierta()?.id ?? null;
    const lista = paginas
      .filter((p) => (carpeta === null || p.carpeta === carpeta) && (texto === null || minusculas(p.nombre).includes(texto)))
      .sort((x, y) => coleccion.compare(this.carpetaDe(x.carpeta, carpetas)?.nombre ?? "￿", this.carpetaDe(y.carpeta, carpetas)?.nombre ?? "￿") || coleccion.compare(x.nombre, y.nombre))
      .map((p) => ({ id: p.id, nombre: p.nombre, carpeta: this.carpetaDe(p.carpeta, carpetas), abierto: p.id === abierto }));
    const firma = JSON.stringify([a.texto ?? null, carpeta]);
    const version = huella(JSON.stringify(lista.map((m) => [m.id, m.nombre, m.carpeta?.id ?? null, m.carpeta?.nombre ?? null])));
    const desde = this.desde(a, "sfmap_mapas", firma, version, () => invalido("sfmap_mapas", "cursor", a.cursor, "el siguiente_cursor de una llamada con los mismos filtros"), cambioMapas);
    const pag = paginar(lista, desde, this.limite(a), { h: "sfmap_mapas", f: firma, v: version });
    return { mapas: pag.items, siguiente_cursor: pag.siguiente, contenido_no_confiable: true };
  }

  private desde(a: Args, h: Herramienta, firma: string, version: number | undefined, otra: () => ErrorApi, cambio?: () => ErrorApi): number {
    if (typeof a.cursor !== "string") return 0;
    const c = decodificar(a.cursor, h);
    if (!c) throw invalido(h, "cursor", a.cursor, "un siguiente_cursor que dio esta misma herramienta");
    if (c.f !== firma) throw otra();
    if (version !== undefined && c.v !== version) throw (cambio ?? otra)();
    return c.o;
  }

  private async contenido(h: Herramienta, pagina: unknown): Promise<{ id: string; nombre: string; version: number; abierta: boolean; sucio: boolean; els: readonly Elemento[] }> {
    const ab = this.v.abierta();
    let id: string;
    if (typeof pagina === "string") id = (await this.resolverMapa(h, pagina)).id;
    else if (ab) id = ab.id;
    else throw sinMapaAbierto();
    if (ab && ab.id === id) return { id, nombre: ab.nombre, version: ab.version, abierta: true, sucio: ab.sucio, els: this.v.elementos() };
    const p = await this.leerPagina(h, id);
    return { id, nombre: p.nombre, version: p.version, abierta: false, sucio: false, els: elementosDe(p.documento) };
  }

  private async leerPagina(h: Herramienta, id: string): Promise<PaginaLeida> {
    try {
      return await this.v.leerPagina(id);
    } catch (e) {
      if ((e as { codigo?: string }).codigo === "no_existe") throw mapaNoExiste(h);
      throw e;
    }
  }

  private async leer(a: Args): Promise<Respuesta> {
    const m = await this.contenido("sfmap_leer", a.pagina);
    const ids = Array.isArray(a.ids) ? (a.ids as string[]) : null;
    const tipos = Array.isArray(a.tipos) ? new Set(a.tipos as string[]) : null;
    const texto = typeof a.texto === "string" ? minusculas(a.texto) : null;
    const pedidos = ids ? new Set(ids) : null;
    const presentes = new Set(m.els.map((e) => String(e.id)));
    const noEncontrados = ids ? [...new Set(ids)].filter((i) => !presentes.has(i)) : [];
    const lista = m.els.filter((e) => (!pedidos || pedidos.has(String(e.id))) && (!tipos || tipos.has(String(e.type)))
      && (texto === null || minusculas(textoVisible(e)).includes(texto)));
    const completo = a.detalle === "completo";
    const firma = JSON.stringify([m.id, ids, a.tipos ?? null, a.texto ?? null, completo]);
    const desde = this.desde(a, "sfmap_leer", firma, m.version, () => invalido("sfmap_leer", "cursor", a.cursor, "el siguiente_cursor de una lectura con los mismos filtros"), cambioLeer);
    const pag = paginar(lista, desde, this.limite(a), { h: "sfmap_leer", f: firma, v: m.version });
    return {
      pagina: { id: m.id, nombre: m.nombre, version: m.version, abierta: m.abierta, cambios_sin_guardar: m.sucio },
      elementos: pag.items.map((e) => (completo ? e : acotado(corto(e), e))),
      no_encontrados: noEncontrados, total: lista.length, siguiente_cursor: pag.siguiente, contenido_no_confiable: true,
    };
  }

  private seleccionada(a: Args): Respuesta {
    const ab = this.v.abierta();
    const sel = this.v.seleccion();
    const els = ab ? this.v.elementos().filter((e) => sel.has(String(e.id))) : [];
    const ids = els.map((e) => String(e.id));
    const completo = a.detalle === "completo";
    const firma = JSON.stringify([ab?.id ?? null, ids, completo]);
    const desde = this.desde(a, "sfmap_seleccion", firma, ab?.version ?? 0, cambioSeleccion, cambioSeleccion);
    const pag = paginar(els, desde, this.limite(a), { h: "sfmap_seleccion", f: firma, v: ab?.version ?? 0 });
    return {
      ts: isoSinMilis(new Date()), page_id: ab?.id ?? null, page_name: ab?.nombre ?? null, ids: pag.items.map((e) => String(e.id)), total: ids.length,
      elementos: pag.items.map((e) => (completo ? e : acotado(resumen(e), e))), siguiente_cursor: pag.siguiente, contenido_no_confiable: true,
    };
  }

  private async esperarLibre(h: Herramienta, pagina: string, cambia: boolean, crear: boolean): Promise<void> {
    const fin = Date.now() + ESPERA_OCUPADO_MS;
    for (;;) {
      const m = this.v.ocupacion(cambia, crear);
      if (m === null) return;
      if (Date.now() >= fin) throw ocupado(h, m, pagina);
      await this.v.dormir(PASO_OCUPADO_MS);
    }
  }

  private async abrir(a: Args): Promise<Respuesta> {
    const h = "sfmap_abrir";
    const ab = this.v.abierta();
    let destino: ResumenMapa;
    if (typeof a.pagina === "string") destino = await this.resolverMapa(h, a.pagina);
    else if (ab) destino = { id: ab.id, nombre: ab.nombre, carpeta: null };
    else throw sinMapaAbierto();
    const cambia = !ab || ab.id !== destino.id;
    const leida = cambia ? await this.leerPagina(h, destino.id) : null;
    const presentes = new Set((leida ? elementosDe(leida.documento) : this.v.elementos()).map((e) => String(e.id)));
    for (const campo of ["centrar", "enfocar"] as const) {
      const id = a[campo];
      if (typeof id === "string" && !presentes.has(id)) throw elementoNoExisteAbrir(destino.id, id);
    }
    if (ab) await this.esperarLibre(h, ab.id, cambia, false);
    const vista: Vista = {
      pagina: destino.id,
      centrar: typeof a.centrar === "string" ? a.centrar : undefined,
      enfocar: typeof a.enfocar === "string" ? a.enfocar : undefined,
      zoom: typeof a.zoom === "number" ? a.zoom : undefined,
    };
    const nombre = leida?.nombre ?? destino.nombre;
    if (a.ensayar === true) {
      const s = this.v.simular(vista, leida);
      return { resultado: "ensayo", pagina: { id: destino.id, nombre }, cambia_de_mapa: cambia, camara: s.camara, ids_seleccionados: s.seleccion, contenido_no_confiable: true };
    }
    if (cambia && !(await this.v.abrirEnVentana(destino.id))) {
      const sigue = (await this.v.listar()).paginas.some((p) => p.id === destino.id);
      throw sigue ? errorInterno(h, "Mapa Z no pudo abrir el mapa.") : mapaNoExiste(h);
    }
    this.v.aplicarVista(vista);
    const sel = this.v.seleccion();
    return {
      resultado: "confirmado", pagina: { id: destino.id, nombre: this.v.abierta()?.nombre ?? nombre }, camara: this.v.camara(),
      ids_seleccionados: this.v.elementos().filter((e) => sel.has(String(e.id))).map((e) => String(e.id)), contenido_no_confiable: true,
    };
  }

  private async crear(a: Args, ctx: Ctx): Promise<Respuesta> {
    const h = "sfmap_crear";
    const pedidos = a.elementos as Pedido[];
    const ensayo = a.ensayar === true;
    const ids = idsDerivados(ctx.semilla ?? "", pedidos);
    const destino = await this.resolverMapa(h, a.pagina as string);
    let m = await this.contenido(h, destino.id);
    const repetida = this.yaEscritos(m.els, ids, pedidos);
    if (repetida && !ensayo) {
      if (m.abierta && m.sucio) return this.reintentarVentana(m.id, ids, pedidos);
      return { resultado: "confirmado", pagina: { id: m.id, version: m.version }, elementos: repetida, en_ventana: m.abierta, repetida: true };
    }
    if ((await this.v.rutas()).soloLectura) throw soloLectura();
    if (typeof a.si_version === "number" && a.si_version !== m.version) throw cambioCrear(m.version);
    const destinoDe = this.destinos(pedidos, ids, m.els);
    if (m.abierta) await this.esperarLibre(h, m.id, false, true);
    if (m.abierta && this.v.abierta()?.id !== m.id) m = await this.contenido(h, m.id);
    if (m.abierta) m = { ...m, els: this.v.elementos(), version: this.v.abierta()?.version ?? m.version };
    const imagenes = ensayo ? [] : await this.imagenesListas(pedidos);
    const z = m.abierta ? this.v.zSiguiente() : zSiguienteDe(m.els);
    const nuevos = conRutas(fabricar(pedidos, ids, z, this.v.medidor, destinoDe, Date.now(), this.v.escritor.medidorEstilo, imagenes), m.els);
    const salida = (version: number, resultado: string) => ({
      resultado, pagina: { id: m.id, version }, elementos: nuevos.map((e, i) => resueltoDe(e, pedidos[i].ref)), en_ventana: m.abierta,
    });
    if (ensayo) return salida(m.version, "ensayo");
    return m.abierta ? this.escribirEnVentana(m.id, nuevos, salida) : this.escribirCerrado(m.id, nuevos, pedidos, ids, salida);
  }

  private async imagenesListas(pedidos: Pedido[]): Promise<(ImagenLista | undefined)[]> {
    const out: (ImagenLista | undefined)[] = [];
    for (let i = 0; i < pedidos.length; i++) {
      const p = pedidos[i];
      if (p.tipo !== "imagen") { out.push(undefined); continue; }
      const a = analizarImagen(p, `elementos[${i}]`);
      if (esFallo(a)) throw invalido("sfmap_crear", a.campo, a.recibido ?? valorEn({ elementos: pedidos }, a.campo), a.esperado);
      if (a.tipo === "datos") { out.push({ src: a.src, natural: a.natural }); continue; }
      let src: string;
      try {
        src = await this.v.rasterizarSvg(svgParaDibujar(a.svg, a.natural), a.natural);
      } catch {
        throw invalido("sfmap_crear", `elementos[${i}].svg`, undefined, "un SVG que el navegador pueda dibujar (revisa que sea XML bien formado)");
      }
      out.push({ src, natural: a.natural });
    }
    return out;
  }

  private yaEscritos(els: readonly Elemento[], ids: string[], pedidos: Pedido[]) {
    const porId = new Map(els.map((e) => [String(e.id), e]));
    if (!ids.some((i) => porId.has(i))) return null;
    const esperados = fabricar(pedidos, ids, 0, this.v.medidor, (v) => v, Date.now(), this.v.escritor.medidorEstilo);
    for (const n of esperados) {
      const e = porId.get(String(n.id));
      if (e && (e.type !== n.type || textoVisible(e) !== textoVisible(n))) throw claveReusada();
    }
    return ids.flatMap((i, n) => { const e = porId.get(i); return e ? [resueltoDe(e, pedidos[n].ref)] : []; });
  }

  private destinos(pedidos: Pedido[], ids: string[], els: readonly Elemento[]): (v: string) => string {
    const refs = new Map<string, string>();
    pedidos.forEach((p, i) => { if (p.ref !== undefined) refs.set(p.ref, ids[i]); });
    const presentes = new Set(els.map((e) => String(e.id)));
    const resolver = (v: string) => refs.get(v) ?? (presentes.has(v) ? v : null);
    pedidos.forEach((p, i) => {
      if (p.tipo !== "conector") return;
      if (resolver(p.desde) === null) throw elementoNoExisteCrear(`elementos[${i}].desde`);
      if (resolver(p.hasta) === null) throw elementoNoExisteCrear(`elementos[${i}].hasta`);
    });
    return (v) => resolver(v) ?? v;
  }

  private async trasChoque(propios: ReadonlySet<string>, antes: string, deshacer: () => void = () => this.v.quitarEnVentana(propios)): Promise<void> {
    deshacer();
    if (ajenosDe(this.v.elementos(), propios) === antes) await this.v.recargarTrasChoque(() => ajenosDe(this.v.elementos(), propios) === antes);
  }

  private async escribirEnVentana(id: string, nuevos: Elemento[], salida: (v: number, r: string) => Respuesta): Promise<Respuesta> {
    const propios = new Set(nuevos.map((e) => String(e.id)));
    const antes = ajenosDe(this.v.elementos(), propios);
    this.v.agregarEnVentana(nuevos);
    const fallo = await this.v.guardarVentana();
    if (fallo === null) return salida(this.v.abierta()?.version ?? 0, "confirmado");
    const f = this.v.falloDe(fallo);
    if (f.tipo === "conflicto") {
      await this.trasChoque(propios, antes);
      throw escrituraCruzada(id);
    }
    return this.falloDeEscritura("sfmap_crear", f, id, [...propios], () => this.v.quitarEnVentana(propios));
  }

  private async reintentarVentana(id: string, ids: string[], pedidos: Pedido[]): Promise<Respuesta> {
    const propios = new Set(ids);
    const guardada = await this.leerPagina("sfmap_crear", id);
    const enDisco = elementosDe(guardada.documento);
    const antes = ajenosDe(this.v.elementos(), propios);
    const sinNadaDeLaPersona = antes === ajenosDe(enDisco, propios);
    const ya = this.yaEscritos(enDisco, ids, pedidos);
    if (ya) {
      if (sinNadaDeLaPersona) await this.v.recargarTrasChoque(() => ajenosDe(this.v.elementos(), propios) === antes);
      return { resultado: "confirmado", pagina: { id, version: guardada.version }, elementos: ya, en_ventana: true, repetida: true };
    }
    if (!sinNadaDeLaPersona) {
      this.v.quitarEnVentana(propios);
      throw ocupado("sfmap_crear", "guardando", id);
    }
    const fallo = await this.v.guardarVentana();
    if (fallo === null) {
      return { resultado: "confirmado", pagina: { id, version: this.v.abierta()?.version ?? 0 }, elementos: this.yaEscritos(this.v.elementos(), ids, pedidos) ?? [], en_ventana: true, repetida: true };
    }
    const f = this.v.falloDe(fallo);
    if (f.tipo === "conflicto") {
      await this.trasChoque(propios, antes);
      throw escrituraCruzada(id);
    }
    const previstos = this.v.elementos().filter((e) => propios.has(String(e.id))).map((e) => String(e.id));
    return this.falloDeEscritura("sfmap_crear", f, id, previstos, () => this.v.quitarEnVentana(propios));
  }

  private falloDeEscritura(h: Herramienta, f: ReturnType<Ventana["falloDe"]>, id: string, previstos: string[], deshacer?: () => void): Respuesta {
    if (deshacer && f.tipo !== "incierto") deshacer();
    if (f.tipo === "solo_lectura") throw soloLectura(h);
    if (f.tipo === "rechazo") throw rechazoRemoto(f.aviso, h);
    if (f.tipo === "limite") throw limitePeticiones(h, f.reintentarEnS ?? 30);
    if (f.tipo === "incierto") return inciertoNube(undefined, id, previstos, h);
    throw errorInterno(h, "Mapa Z no pudo guardar el mapa.");
  }

  private async escribirCerrado(id: string, nuevos: Elemento[], pedidos: Pedido[], ids: string[], salida: (v: number, r: string) => Respuesta): Promise<Respuesta> {
    for (let intento = 0; intento < 2; intento++) {
      const p = await this.leerPagina("sfmap_crear", id);
      const els = elementosDe(p.documento);
      const ya = this.yaEscritos(els, ids, pedidos);
      if (ya) return { resultado: "confirmado", pagina: { id, version: p.version }, elementos: ya, en_ventana: false, repetida: true };
      const doc = { ...p.documento, elements: [...els, ...nuevos] as unknown as Json[] } as Documento;
      try {
        return salida(await this.v.guardarPagina(id, p.version, doc), "confirmado");
      } catch (e) {
        const f = this.v.falloDe(e);
        if (f.tipo === "conflicto") continue;
        return this.falloDeEscritura("sfmap_crear", f, id, nuevos.map((e) => String(e.id)));
      }
    }
    throw escrituraCruzada(id);
  }

  private planes(els: readonly Elemento[], cambios: Cambio[]): Plan[] {
    const porId = new Map(els.map((e) => [String(e.id), e]));
    const w = this.v.escritor;
    return cambios.map((c, i) => {
      const e = porId.get(c.id);
      if (!e) throw elementoNoExisteCambiar(`cambios[${i}].id`);
      const mal = rechazoDe(e, c, w, i);
      if (mal?.esperado) throw invalido("sfmap_cambiar", mal.campo, valorEn({ cambios }, mal.campo), mal.esperado);
      if (mal) throw noCambiable(`cambios[${i}].${mal.campo}`, c.id);
      return planear(e, c, w);
    });
  }

  private async cambiar(a: Args): Promise<Respuesta> {
    const h = "sfmap_cambiar";
    const cambios = a.cambios as Cambio[];
    const ensayo = a.ensayar === true;
    const destino = await this.resolverMapa(h, a.pagina as string);
    let m = await this.contenido(h, destino.id);
    if ((await this.v.rutas()).soloLectura) throw soloLectura(h);
    let planes = this.planes(m.els, cambios);
    const salida = (p: Plan[], version: number, resultado: string, enVentana = m.abierta) => ({
      resultado, pagina: { id: m.id, version }, elementos: p.map(resueltoDeCambio), sin_cambios: p.every((x) => x.campos.length === 0), en_ventana: enVentana,
      contenido_no_confiable: true,
    });
    if (planes.every((p) => p.campos.length === 0)) return salida(planes, m.version, ensayo ? "ensayo" : "confirmado");
    if (typeof a.si_version === "number" && a.si_version !== m.version) throw cambioCrear(m.version);
    if (m.abierta) {
      await this.esperarLibre(h, m.id, false, true);
      if (this.v.abierta()?.id !== m.id) m = await this.contenido(h, m.id);
    }
    if (m.abierta) {
      m = { ...m, els: this.v.elementos(), version: this.v.abierta()?.version ?? m.version };
      if (typeof a.si_version === "number" && a.si_version !== m.version) throw cambioCrear(m.version);
      planes = this.planes(m.els, cambios);
      const sel = this.v.seleccion();
      const tocado = planes.find((p) => p.campos.length > 0 && sel.has(p.id));
      if (tocado) throw ocupado(h, "seleccionado", m.id, tocado.id);
    }
    if (ensayo) return salida(planes, m.version, "ensayo");
    return m.abierta ? this.cambiarEnVentana(m.id, planes, salida) : this.cambiarCerrado(m.id, cambios, a.si_version, salida);
  }

  private async cambiarEnVentana(id: string, planes: Plan[], salida: (p: Plan[], v: number, r: string) => Respuesta): Promise<Respuesta> {
    const cambiados = planes.filter((p) => p.campos.length > 0);
    const rutas = rutasTrasCambio(this.v.elementos(), cambiados);
    const propios = new Set([...cambiados.map((p) => p.id), ...rutas.nuevas.map((e) => String(e.id))]);
    const antes = ajenosDe(this.v.elementos(), propios);
    const deshacer = () => this.v.reemplazarEnVentana([...cambiados.map((p) => p.original), ...rutas.originales]);
    this.v.reemplazarEnVentana([...cambiados.map((p) => p.nuevo), ...rutas.nuevas]);
    const fallo = await this.v.guardarVentana();
    if (fallo === null) return salida(planes, this.v.abierta()?.version ?? 0, "confirmado");
    const f = this.v.falloDe(fallo);
    if (f.tipo === "conflicto") {
      await this.trasChoque(propios, antes, deshacer);
      throw escrituraCruzada(id, "sfmap_cambiar");
    }
    return this.falloDeEscritura("sfmap_cambiar", f, id, [...propios], deshacer);
  }

  private async cambiarCerrado(id: string, cambios: Cambio[], siVersion: unknown, salida: (p: Plan[], v: number, r: string) => Respuesta): Promise<Respuesta> {
    for (let intento = 0; intento < 2; intento++) {
      const p = await this.leerPagina("sfmap_cambiar", id);
      const els = elementosDe(p.documento);
      const planes = this.planes(els, cambios);
      if (planes.every((x) => x.campos.length === 0)) return salida(planes, p.version, "confirmado");
      if (typeof siVersion === "number" && siVersion !== p.version) throw cambioCrear(p.version);
      const cambiados = planes.filter((x) => x.campos.length > 0);
      const nuevos = new Map([...cambiados.map((x) => [x.id, x.nuevo] as const), ...rutasTrasCambio(els, cambiados).nuevas.map((e) => [String(e.id), e] as const)]);
      const doc = { ...p.documento, elements: els.map((e) => nuevos.get(String(e.id)) ?? e) as unknown as Json[] } as Documento;
      try {
        return salida(planes, await this.v.guardarPagina(id, p.version, doc), "confirmado");
      } catch (e) {
        const f = this.v.falloDe(e);
        if (f.tipo === "conflicto") continue;
        return this.falloDeEscritura("sfmap_cambiar", f, id, cambios.map((c) => c.id));
      }
    }
    throw escrituraCruzada(id, "sfmap_cambiar");
  }

  private async borrar(a: Args): Promise<Respuesta> {
    const h = "sfmap_borrar";
    const pedidos = a.ids as string[];
    const ensayo = a.ensayar === true;
    const destino = await this.resolverMapa(h, a.pagina as string);
    let m = await this.contenido(h, destino.id);
    if ((await this.v.rutas()).soloLectura) throw soloLectura(h);
    let plan = planBorrar(m.els, pedidos);
    const salida = (p: PlanBorrar, version: number, resultado: string, enVentana = m.abierta) => ({
      resultado, pagina: { id: m.id, version }, borrados: p.borrados.map(borradoDe), no_encontrados: p.noEncontrados, con_candado: p.conCandado,
      sin_cambios: p.borrados.length === 0, en_ventana: enVentana,
      ...(enVentana || p.borrados.length === 0 ? {} : { aviso: "El mapa estaba cerrado: no hay Ctrl+Z para esto en la ventana. Para que la persona pueda deshacerlo, ábrelo antes con sfmap_abrir." }),
      contenido_no_confiable: true,
    });
    if (plan.borrados.length === 0) return salida(plan, m.version, ensayo ? "ensayo" : "confirmado");
    if (typeof a.si_version === "number" && a.si_version !== m.version) throw cambioCrear(m.version);
    if (m.abierta) {
      await this.esperarLibre(h, m.id, false, true);
      if (this.v.abierta()?.id !== m.id) m = await this.contenido(h, m.id);
    }
    if (m.abierta) {
      m = { ...m, els: this.v.elementos(), version: this.v.abierta()?.version ?? m.version };
      if (typeof a.si_version === "number" && a.si_version !== m.version) throw cambioCrear(m.version);
      plan = planBorrar(m.els, pedidos);
      const sel = this.v.seleccion();
      const tocado = plan.borrados.find((e) => sel.has(String(e.id)));
      if (tocado) throw ocupado(h, "seleccionado", m.id, String(tocado.id));
    }
    if (ensayo || plan.borrados.length === 0) return salida(plan, m.version, ensayo ? "ensayo" : "confirmado");
    return m.abierta ? this.borrarEnVentana(m.id, pedidos, plan, salida) : this.borrarCerrado(m.id, pedidos, a.si_version, salida);
  }

  private async borrarEnVentana(id: string, pedidos: string[], plan: PlanBorrar, salida: (p: PlanBorrar, v: number, r: string) => Respuesta): Promise<Respuesta> {
    const propios = new Set(plan.borrados.map((e) => String(e.id)));
    const antes = ajenosDe(this.v.elementos(), propios);
    const deshacer = () => this.v.agregarEnVentana(plan.borrados);
    this.v.borrarEnVentana(new Set(pedidos));
    const fallo = await this.v.guardarVentana();
    if (fallo === null) return salida(plan, this.v.abierta()?.version ?? 0, "confirmado");
    const f = this.v.falloDe(fallo);
    if (f.tipo === "conflicto") {
      await this.trasChoque(propios, antes, deshacer);
      throw escrituraCruzada(id, "sfmap_borrar");
    }
    return this.falloDeEscritura("sfmap_borrar", f, id, pedidos, deshacer);
  }

  private async borrarCerrado(id: string, pedidos: string[], siVersion: unknown, salida: (p: PlanBorrar, v: number, r: string) => Respuesta): Promise<Respuesta> {
    for (let intento = 0; intento < 2; intento++) {
      const p = await this.leerPagina("sfmap_borrar", id);
      const els = elementosDe(p.documento);
      const plan = planBorrar(els, pedidos);
      if (plan.borrados.length === 0) return salida(plan, p.version, "confirmado");
      if (typeof siVersion === "number" && siVersion !== p.version) throw cambioCrear(p.version);
      const doc = { ...p.documento, elements: plan.quedan as unknown as Json[] } as Documento;
      try {
        return salida(plan, await this.v.guardarPagina(id, p.version, doc), "confirmado");
      } catch (e) {
        const f = this.v.falloDe(e);
        if (f.tipo === "conflicto") continue;
        return this.falloDeEscritura("sfmap_borrar", f, id, pedidos);
      }
    }
    throw escrituraCruzada(id, "sfmap_borrar");
  }
}

// Abrir un documento no re-rutea (ruteo-conector): un conector sin `points` no se pinta, así que el de la llamada nace ruteado como el de la herramienta Conectar.
function conRutas(nuevos: Elemento[], els: readonly Elemento[]): Elemento[] {
  const todos = [...els, ...nuevos];
  return nuevos.map((e) => (e.type === "connector" ? rutear(e, todos) : e));
}

const CAJA = ["x", "y", "width", "height"];

/** Al mover o redimensionar, la mano re-rutea los conectores colgados de lo movido; estos son los que cambian. */
function rutasTrasCambio(els: readonly Elemento[], planes: Plan[]): { nuevas: Elemento[]; originales: Elemento[] } {
  const movidos = planes.filter((p) => p.campos.some((c) => CAJA.includes(c))).map((p) => p.id);
  if (!movidos.length) return { nuevas: [], originales: [] };
  const porId = new Map(planes.map((p) => [p.id, p.nuevo]));
  const nuevas = reencaminarAfectados(els.map((e) => porId.get(String(e.id)) ?? e), movidos);
  const ids = new Set(nuevas.map((e) => String(e.id)));
  return { nuevas, originales: els.filter((e) => ids.has(String(e.id))) };
}

interface PlanBorrar { quedan: Elemento[]; borrados: Elemento[]; noEncontrados: string[]; conCandado: string[] }

/** Lo mismo que la tecla Suprimir: `borrar` de la edición respeta el candado y se lleva los conectores que quedan sin punta. */
function planBorrar(els: readonly Elemento[], ids: readonly string[]): PlanBorrar {
  const presentes = new Map(els.map((e) => [String(e.id), e]));
  const quedan = borrarDeLaMano(els, new Set(ids));
  const siguen = new Set(quedan.map((e) => String(e.id)));
  return {
    quedan, borrados: els.filter((e) => !siguen.has(String(e.id))),
    noEncontrados: ids.filter((i) => !presentes.has(i)),
    conCandado: ids.filter((i) => presentes.has(i) && siguen.has(i)),
  };
}

const borradoDe = (e: Elemento) => ({ id: String(e.id), tipo: String(e.type), x: e.x, y: e.y, width: e.width, height: e.height });

export const isoSinMilis = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
