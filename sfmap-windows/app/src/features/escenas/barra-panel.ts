import { Lienzo } from "../lienzo";
import { el, type Elemento } from "../modelo";
import { BarraContextual, paletas, Recientes } from "../barra-contextual";
import { ajustesTinta, AMBITO_TINTA, ponerTinta, Rail } from "../herramientas";
import { capturarDom, type Entorno } from "../hojas-dev";
import { clic } from "./conductor";
import { cargar } from "./comun";
import { Cuenta, traza } from "./traza";

function nodo(id: string, x: number): Elemento {
  return {
    id, type: "shape", shape: "diamond", role: "card", x, y: 0, width: 300, height: 160, rotation: 0, zIndex: 1, opacity: 1,
    locked: false, version: 1, createdAt: 0, updatedAt: 0,
  };
}

function pulsar(b: Element | null): boolean {
  if (!(b instanceof HTMLElement)) return false;
  const r = b.getBoundingClientRect();
  clic(b, { x: r.width / 2, y: r.height / 2 });
  return true;
}

function pulsarEn(c: Element | null, fx: number, fy: number): void {
  if (!(c instanceof HTMLElement)) return;
  const r = c.getBoundingClientRect();
  clic(c, { x: r.width * fx, y: r.height * fy });
}

function hsv(hex: string): { s: number; v: number } {
  const n = parseInt(hex.slice(1, 7), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return { s: mx === 0 ? 0 : (mx - mn) / mx, v: mx };
}

function escribirHex(campo: HTMLInputElement, valor: string): void {
  campo.focus();
  campo.value = valor;
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
  campo.dispatchEvent(new Event("change", { bubbles: true }));
}

function guardarRecientes(r: Recientes, ambito: string): () => void {
  const antes = r.lista(ambito);
  return () => { r.olvidarTodo(ambito); for (const c of [...antes].reverse()) r.recordar(c, ambito); };
}

function png(c: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((ok, fallo) => c.toBlob((b) => {
    if (b) void b.arrayBuffer().then((x) => ok(new Uint8Array(x)), fallo); else fallo(new Error("toBlob no devolvio nada"));
  }, "image/png"));
}

type Fotografo = (objetivo: Element | null, nombre: string, ...copias: string[]) => Promise<{ archivo: string; medida: string } | null>;

function fotografo(caja: HTMLElement, entorno: Entorno): Fotografo {
  return async (objetivo, nombre, ...copias) => {
    if (!(objetivo instanceof HTMLElement)) return null;
    const antes = caja.style.left;
    caja.style.left = "0px";
    try {
      const r = objetivo.getBoundingClientRect();
      const vacio = document.createElement("canvas");
      vacio.width = vacio.height = 1;
      const fuera = new Map([...document.querySelectorAll("canvas")].filter((c) => !c.closest(".sf-raiz")).map((c) => [c, vacio] as const));
      const pagina = await capturarDom(innerWidth, innerHeight, fuera);
      const c = document.createElement("canvas");
      c.width = Math.ceil(r.width);
      c.height = Math.ceil(r.height);
      c.getContext("2d")?.drawImage(pagina, r.left, r.top, c.width, c.height, 0, 0, c.width, c.height);
      const carpeta = await entorno.temporal(), datos = await png(c);
      const ruta = (n: string) => `${carpeta.replace(/[\\/]+$/, "")}${carpeta.includes("\\") ? "\\" : "/"}${n}.png`;
      for (const n of [nombre, ...copias]) await entorno.escribir(ruta(n), datos);
      return { archivo: ruta(nombre), medida: `${Math.trunc(r.width)}x${Math.trunc(r.height)}` };
    } catch {
      return null;
    } finally {
      caja.style.left = antes;
    }
  };
}

export async function barraPanelFueraDePantalla(entorno: Entorno): Promise<void> {
  const caja = document.createElement("div");
  caja.style.cssText = "position:fixed;left:-20000px;top:0;width:1400px;height:900px;overflow:hidden;z-index:2147483647";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:1400px;height:900px;display:block";
  caja.append(canvas);
  document.body.append(caja);
  const l = new Lienzo(canvas);
  const recientes = new Recientes();
  const barra = new BarraContextual(l, { recientes });
  const devolverRelleno = guardarRecientes(recientes, "relleno"), devolverTinta = guardarRecientes(recientes, AMBITO_TINTA);
  const tintaUsuario = ajustesTinta();
  try {
    await prueba(l, barra, recientes, fotografo(caja, entorno));
  } finally {
    devolverRelleno(); devolverTinta(); ponerTinta(tintaUsuario);
    barra.destruir(); l.destruir(); caja.remove();
  }
}

async function prueba(l: Lienzo, barra: BarraContextual, recientes: Recientes, foto: Fotografo): Promise<void> {
  const k = new Cuenta();
  const exigir = (q: string, c: boolean) => k.exigir(q, c);
  const raiz = barra.raiz;
  const boton = (id: string) => raiz.querySelector(`[data-testid="barra-${id}"]`);
  const rellenoRombo = (): string | undefined => {
    const c = l.porId("n:rombo")?.color;
    const f = c && typeof c === "object" && !Array.isArray(c) ? c.fill : undefined;
    return typeof f === "string" ? f : undefined;
  };
  const cambiarRombo = (f: (e: Elemento) => Elemento) =>
    l.editar("escena", (els) => els.map((e) => (el.id(e) === "n:rombo" ? f(e) : e)));

  cargar(l, [nodo("n:rombo", 0), nodo("n:otro", 500)]);
  l.camara.poner({ x: 400, y: 80, zoom: 1 });
  l.ponerHerramienta("seleccionar");
  l.seleccion.poner(["n:rombo"]);
  barra.refrescar();

  barra.abrirPanelDePrueba("contorno");
  exigir("el panel de trazo abre", barra.hayPanelAbierto);
  const panel = raiz.querySelector<HTMLElement>("[data-panel-id]");
  if (panel) traza(`BARRA_PANEL panel de contorno ${Math.trunc(panel.offsetWidth)}x${Math.trunc(panel.offsetHeight)}`);
  const fContorno = await foto(panel, "panel-contorno");
  if (fContorno) traza(`BARRA_PANEL panel de contorno → ${fContorno.archivo}`);

  for (const g of [3, 4, 5, 6]) cambiarRombo((e) => el.ponerTrazo(e, { width: g }));
  exigir("y SIGUE abierto tras mover el grosor cuatro veces", barra.hayPanelAbierto);
  exigir("y sigue siendo el mismo panel", barra.panelAbierto === "contorno");

  l.seleccion.poner(["n:otro"]);
  exigir("cambiar de selección SÍ cierra el panel", !barra.hayPanelAbierto);

  l.seleccion.poner(["n:rombo"]);
  const sinColor = boton("contorno")?.innerHTML;
  cambiarRombo((e) => el.ponerColor(e, { stroke: "#d99a1f" }));
  barra.refrescar();
  const conColor = boton("contorno")?.innerHTML;
  exigir("el cuadro del contorno CAMBIA con el color del elemento", sinColor !== undefined && conColor !== undefined && sinColor !== conColor);
  const fBarra = await foto(raiz.querySelector(".sf-barra"), "barra", "barra-oro");
  if (fBarra) traza(`BARRA_PANEL foto → ${fBarra.archivo} (${fBarra.medida})`);

  recientes.olvidarTodo("relleno");
  barra.refrescar();
  exigir("la barra trae el botón de relleno", pulsar(boton("relleno")));
  const espectro = (p: string) => raiz.querySelector<HTMLElement>(`[data-testid="espectro-relleno${p}"]`);
  if (!espectro("")) {
    exigir("el panel de relleno trae su paleta", false);
    traza(k.cierre("BARRA_PANEL"));
    return;
  }
  exigir("y la paleta del RELLENO monta el espectro", !!espectro("-cuadro") && !!espectro("-tono"));
  const caja = barra.paletaAbierta?.cajaCuadro;
  const mudo = caja ? barra.paletaAbierta?.colorEn(caja.x + caja.w * 0.4, caja.y + caja.h * 0.55) ?? null : null;
  const m = mudo ? hsv(mudo) : { s: 0, v: 0 };
  exigir(`el cuadro da un tono MUDO, que las dos barras no podían (${mudo ?? "—"})`, m.s > 0.2 && m.s < 0.6 && m.v > 0.2 && m.v < 0.8);
  const campo = raiz.querySelector<HTMLInputElement>('[data-testid="hex-relleno"]');
  if (campo) escribirHex(campo, "#3a6ff0");
  exigir("escribir un hex exacto lo pone", rellenoRombo() === "#3a6ff0");
  if (campo) escribirHex(campo, "no soy un color");
  exigir("y uno inválido no rompe nada", rellenoRombo() === "#3a6ff0");
  const campo2 = raiz.querySelector<HTMLInputElement>('[data-testid="hex-relleno"]');
  exigir("el panel monta el campo hex", !!campo2);
  exigir(`y sigue al cuadro (${campo2?.value ?? "—"})`, campo2?.value === "#3a6ff0");
  pulsarEn(espectro("-tono"), 1 / 3, 0.5);
  const tras = rellenoRombo();
  const elegido = tras !== undefined && tras !== "#3a6ff0" ? tras : null;
  exigir(`y el punto del arcoíris devuelve un color (${elegido ?? "—"})`, elegido !== null);
  const relleno = rellenoRombo();
  exigir(`y pulsarlo pinta el elemento con ÉL (${relleno ?? "—"})`, relleno !== undefined && relleno === elegido);
  exigir("un color del arcoíris NO es ninguna de las muestras", typeof relleno === "string" && !paletas.RELLENOS.some((p) => p.color === relleno));
  exigir("el color soltado se queda en TUS COLORES", recientes.lista("relleno")[0] === elegido);
  barra.cerrarPanel();
  pulsar(boton("relleno"));
  if (!espectro("")) { exigir("el panel reabre", false); traza(k.cierre("BARRA_PANEL")); return; }
  exigir("y sigue ahí cuando el panel se vuelve a abrir", recientes.lista("relleno")[0] === elegido);
  cambiarRombo((e) => el.ponerColor(e, { fill: null }));
  pulsar(raiz.querySelector('[data-testid="reciente-relleno-0"]'));
  exigir(`y pulsar la casilla lo vuelve a poner (${rellenoRombo() ?? "—"})`, rellenoRombo() === elegido);
  const fRelleno = await foto(raiz.querySelector("[data-panel-id]"), "panel-relleno");
  if (fRelleno) traza(`BARRA_PANEL panel de relleno → ${fRelleno.archivo}`);

  barra.cerrarPanel();
  cargar(l, [{ id: "t:trazo", type: "ink", x: 0, y: 0, size: 4, points: [{ x: 0, y: 0 }, { x: 60, y: 20 }] }]);
  l.seleccion.poner(["t:trazo"]);
  barra.refrescar();
  exigir("un trazo trae su botón de color", pulsar(boton("color-tinta")));
  const tono = raiz.querySelector('[data-testid$="-tono"]');
  exigir("y abre el MISMO panel, con espectro", !!raiz.querySelector('[data-testid^="espectro-"][data-testid$="-cuadro"]') && !!tono);
  const antesTinta = l.porId("t:trazo")?.color;
  pulsarEn(tono, 0.5, 0.5);
  exigir("y su arcoíris devuelve color", l.porId("t:trazo")?.color !== antesTinta && typeof l.porId("t:trazo")?.color === "string");

  recientes.olvidarTodo(AMBITO_TINTA);
  for (const c of ["#8C27F1", "#ff9101", "#0d9bd4"]) recientes.recordar(c, AMBITO_TINTA);
  ponerTinta({ color: "#8C27F1", grosor: 4 });
  const rail = new Rail(l);
  try {
    rail.abrirGrupoDe("pen");
    const pt = rail.raiz.querySelector<HTMLElement>('[data-testid="panel-tinta"]');
    exigir("la paleta del lápiz cabe entera en su caja", !!pt && pt.offsetHeight > 0 && pt.scrollHeight <= pt.offsetHeight + 1);
    const fPaleta = await foto(pt, "paleta-lapiz");
    if (fPaleta) traza(`BARRA_PANEL paleta del lápiz → ${fPaleta.archivo}`);
    pulsar(rail.raiz.querySelector('[data-testid="tinta-reciente-0"]'));
    const elegido2 = ajustesTinta().color;
    exigir(`y pulsar uno de TUS COLORES lo elige (${elegido2 ?? "—"})`, elegido2 === "#0d9bd4");
  } finally {
    rail.destruir();
  }
  traza(k.cierre("BARRA_PANEL"));
}
