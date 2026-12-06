import { puntosDe, type Lienzo, type Punto } from "../lienzo";
import { crear, el, type Elemento } from "../modelo";
import { medidorCanvas } from "../edicion";
import { cerrarEditor } from "../editor-texto";
import { acomodarSeleccion } from "../acomodar";
import { reruteaTodo, rutear } from "../ruteo-conector";
import { centroGiro, puertosDe } from "../superposiciones";
import { ajustesTinta, GROSORES_TINTA, ponerTinta, railDe } from "../herramientas";
import { aplicarTipografia, crearMedidor, primitivasCanvas } from "../barra-contextual";
import { arrastrar, clic, clicLienzo, esperar, mover, rueda, teclaCon } from "./conductor";
import { aVista, caja, centroCaja, figura, limpiar, ultimo } from "./comun";
import { entornoReal, type Entorno } from "../hojas-dev";
import { esperarTrazoReal, lapizRealPedido } from "./lapiz-real";
import { estadoParaSonda } from "./sonda";
import { Cuenta, dbl, fijo, traza } from "./traza";

const formas = (l: Lienzo) => l.elementos.filter((e) => el.tipo(e) === "shape");
const xs = (l: Lienzo) => formas(l).map(el.x).join(",");
const porTestid = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const visible = (n: HTMLElement | null) => !!n && n.getClientRects().length > 0;

function pulsar(b: HTMLElement): void {
  const r = b.getBoundingClientRect();
  clic(b, { x: r.width / 2, y: r.height / 2 });
}

function puntoDeTinta(l: Lienzo): void {
  const b = railDe(l)?.raiz.querySelector<HTMLElement>('[data-testid="rail-tinta"]');
  if (!b) return;
  const r = b.getBoundingClientRect();
  clic(b, { x: r.width - 8, y: r.height - 8 });
}

function dosCajas(l: Lienzo, herramienta: string): void {
  limpiar(l);
  const a = figura("rect", { x: -420, y: -60, width: 180, height: 120 }, 1, "A");
  const b = figura("rect", { x: 220, y: -60, width: 180, height: 120 }, 2, "B");
  l.cargarDocumento({ schemaVersion: 4, elements: [a, b] });
  l.camara.poner({ x: 0, y: 0, zoom: 1 });
  l.ponerHerramienta(herramienta);
}

const ruta = (c: Elemento | undefined): Punto[] => (c ? puntosDe(c.points) : []);

export async function gauntlet(l: Lienzo, entorno: Entorno = entornoReal): Promise<void> {
  const real = await lapizRealPedido(entorno);
  const k = new Cuenta();
  const exigir = (q: string, c: boolean) => k.exigir(q, c);
  const tintaUsuario = ajustesTinta();
  limpiar(l);

  for (const [de, a] of [[{ x: 200, y: 200 }, { x: 380, y: 320 }], [{ x: 500, y: 420 }, { x: 680, y: 540 }], [{ x: 800, y: 200 }, { x: 980, y: 320 }]]) {
    await esperar(0.35); l.ponerHerramienta("rect");
    await esperar(0.35); arrastrar(l, de, a); cerrarEditor(l, false);
  }
  await esperar(0.35); exigir("arrastrar crea tres figuras", l.elementos.length === 3);

  await esperar(0.35);
  l.ponerHerramienta("seleccionar");
  arrastrar(l, { x: 120, y: 120 }, { x: 1060, y: 620 });
  await esperar(0.35); exigir("la marquesina selecciona las tres", l.seleccion.tamano === 3);

  await esperar(0.35);
  l.editar("conectar", (els) => {
    const ids = els.map(el.id);
    return reruteaTodo([...els, crear.conector(ids[0], ids[1]), crear.conector(ids[1], ids[2])]);
  });
  l.seleccion.poner(formas(l).map(el.id));
  await esperar(0.35);
  {
    const antes = xs(l);
    const r = acomodarSeleccion(l);
    exigir(`acomodar mueve las tres (${r.movidos})`, r.movidos === 3 && antes !== xs(l));
  }

  await esperar(0.35);
  {
    const despuesDeAcomodar = xs(l);
    l.deshacer();
    exigir("deshacer revierte el acomodo entero", xs(l) !== despuesDeAcomodar);
    l.rehacer();
    exigir("rehacer lo vuelve a poner", xs(l) === despuesDeAcomodar);
  }

  await esperar(0.35);
  {
    l.seleccion.poner([el.id(formas(l)[0])]);
    const e = l.porId(l.seleccion.lista[0])!;
    const c = caja(e), anchoAntes = c.width;
    const se = aVista(l, { x: c.x + c.width, y: c.y + c.height });
    arrastrar(l, se, { x: se.x + 120, y: se.y + 60 });
    const anchoDespues = el.ancho(l.porId(el.id(e))!);
    exigir(`la manija SE ensancha (${Math.trunc(anchoAntes)}→${Math.trunc(anchoDespues)})`, anchoDespues > anchoAntes + 60);
  }

  await esperar(0.35);
  {
    const id = l.seleccion.lista[0];
    const p = aVista(l, centroGiro(l.cajaVisual(l.porId(id)!), l.camara.zoom));
    arrastrar(l, p, { x: p.x + 150, y: p.y + 150 });
    exigir("el tirador gira", Math.abs(el.giro(l.porId(id)!)) > 0.05);
  }

  await esperar(0.35);
  l.ponerHerramienta("pen");
  if (real) await esperarTrazoReal(l);
  else arrastrar(l, { x: 300, y: 620 }, { x: 640, y: 700 });
  exigir("el lápiz deja un trazo", l.elementos.some((e) => el.tipo(e) === "ink"));

  await esperar(0.35);
  l.ponerHerramienta("eraser");
  {
    const tinta = l.elementos.find((e) => el.tipo(e) === "ink");
    if (tinta) {
      const p = aVista(l, centroCaja(tinta));
      arrastrar(l, { x: p.x - 30, y: p.y }, { x: p.x + 30, y: p.y });
      exigir("la goma se come el trazo", !l.elementos.some((e) => el.tipo(e) === "ink"));
    }
  }

  await esperar(0.35);
  {
    l.ponerHerramienta("seleccionar");
    l.seleccion.poner([el.id(formas(l)[0])]);
    const antes = l.elementos.length;
    teclaCon("c", { ctrl: true });
    await esperar(0.15);
    teclaCon("v", { ctrl: true });
    await esperar(0.15);
    exigir("copiar y pegar añade uno", l.elementos.length === antes + 1);
  }

  await esperar(0.35);
  {
    const antes = l.elementos.length;
    teclaCon("d", { ctrl: true });
    exigir("⌘D duplica", l.elementos.length === antes + 1);
    teclaCon("Delete", {}, "Delete");
    exigir("Supr elimina", l.elementos.length === antes);
  }

  await esperar(0.35);
  teclaCon("p");
  exigir("la tecla P cambia al lápiz", l.herramienta === "pen");
  teclaCon("v");
  exigir("la tecla V vuelve a seleccionar", l.herramienta === "seleccionar");

  await esperar(0.5);
  {
    limpiar(l);
    const a = figura("rect", { x: -520, y: -60, width: 160, height: 110 }, 1, "A");
    const b = figura("rect", { x: 360, y: -60, width: 160, height: 110 }, 2, "B");
    const c = crear.conector(el.id(a), el.id(b), -1, "e", "w");
    l.cargarDocumento({ schemaVersion: 4, elements: [a, b, rutear(c, [a, b, c])] });
    l.seleccion.poner([el.id(c)]);
    l.camara.poner({ x: 0, y: 0, zoom: 1 });
  }
  await esperar(0.5);
  codo: {
    const c = l.elementos.find((e) => el.tipo(e) === "connector");
    if (!c) { exigir("hay un conector que doblar", false); break codo; }
    const pts = ruta(c);
    let mejor = { largo: -1, m: { x: 0, y: 0 } };
    for (let i = 0; i < pts.length - 1; i++) {
      const m = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
      if (l.elementoEn(m) === null || el.id(l.elementoEn(m)!) !== el.id(c)) continue;
      const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (d > mejor.largo) mejor = { largo: d, m };
    }
    if (mejor.largo <= 0) { exigir("hay un tramo despejado que agarrar", false); break codo; }
    const p = aVista(l, mejor.m);
    arrastrar(l, p, { x: p.x, y: p.y + 110 });
    const ahora = l.porId(el.id(c));
    const codos = (Array.isArray(ahora?.waypoints) ? ahora.waypoints : []) as { x?: number; y?: number }[];
    exigir("arrastrar el cuerpo del conector inserta un codo", codos.length === 1);
    const r = ruta(ahora);
    const cx = Number(codos[0]?.x ?? 0), cy = Number(codos[0]?.y ?? 0);
    let pasa = false;
    for (let i = 0; i < r.length - 1; i++) {
      const a = r[i], b = r[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      if (l2 === 0) continue;
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / l2));
      if (Math.hypot(cx - (a.x + t * dx), cy - (a.y + t * dy)) < 1) { pasa = true; break; }
    }
    exigir("y la ruta pasa por él", pasa);
    const verticales: number[] = [];
    for (let i = 0; i < r.length - 1; i++) if (Math.abs(r[i].x - r[i + 1].x) < 0.5) verticales.push(r[i].x);
    exigir("y no se dobla sobre sí misma", new Set(verticales).size === verticales.length);
  }

  await esperar(0.5);
  dosCajas(l, "seleccionar");
  await esperar(0.5);
  {
    const [a, b] = l.elementos;
    const puerto = aVista(l, puertosDe(a, l.camara.zoom).find((q) => q.id === "e")!.p);
    mover(l, puerto);
    const antes = l.elementos.length;
    arrastrar(l, puerto, aVista(l, centroCaja(b)));
    const conectores = l.elementos.filter((e) => el.tipo(e) === "connector");
    exigir("del puerto de A al cuerpo de B: NACE un conector", conectores.length === 1);
    exigir(`y NO nace una figura nueva (${antes}→${l.elementos.length})`, l.elementos.length === antes + 1);
    const c = conectores[0];
    if (c) exigir("y une A con B", el.desdeId(c) === el.id(a) && el.hastaId(c) === el.id(b));
  }

  await esperar(0.5);
  limpiar(l);
  l.ponerHerramienta("rect");
  arrastrar(l, { x: 400, y: 300 }, { x: 620, y: 440 });
  cerrarEditor(l, false);
  l.ponerHerramienta("seleccionar");
  await esperar(0.5);
  botones: {
    const n = l.elementos.length;
    const undo = porTestid("estado-deshacer") as HTMLButtonElement | null, redo = porTestid("estado-rehacer") as HTMLButtonElement | null;
    if (!undo || !redo) { exigir("la barra tiene botones de deshacer y rehacer", false); break botones; }
    exigir("el botón de deshacer está VIVO tras crear algo", !undo.disabled);
    pulsar(undo);
    exigir(`y al pulsarlo se deshace (${n}→${l.elementos.length})`, l.elementos.length === n - 1);
    exigir("el de rehacer se enciende", !redo.disabled);
    pulsar(redo);
    exigir("y al pulsarlo se rehace", l.elementos.length === n);
  }

  await esperar(0.5);
  {
    const n = l.elementos.length;
    teclaCon("z", { ctrl: true });
    exigir("⌘Z deshace", l.elementos.length === n - 1);
    teclaCon("Z", { ctrl: true, shift: true }, "KeyZ");
    exigir("⌘⇧Z rehace", l.elementos.length === n);
  }

  await esperar(0.5);
  {
    limpiar(l);
    l.ponerHerramienta("sticky");
    clicLienzo(l, { x: 600, y: 400 });
    cerrarEditor(l, false);
    exigir("la nota nace con el rol amarillo", !!l.elementos[0] && el.rol(l.elementos[0]) === "nota");
    const z0 = l.camara.zoom;
    rueda(l, 10, 0, { ctrl: true });
    exigir(`scroll ARRIBA acerca (${fijo(z0, 2)}→${fijo(l.camara.zoom, 2)})`, l.camara.zoom > z0);
    rueda(l, -10, 0, { ctrl: true });
    exigir("scroll ABAJO aleja", l.camara.zoom < z0 + 0.001);
    l.camara.poner({ x: 0, y: 0, zoom: 1 });
    rueda(l, -20);
    exigir(`la rueda sin ⌘ MUEVE en vertical (y=${dbl(l.camara.y)})`, l.camara.y !== 0);
    exigir("y no toca el zoom", Math.abs(l.camara.zoom - 1) < 0.0001);
    const yTrasVertical = l.camara.y;
    rueda(l, 0, -20);
    exigir(`el giro HORIZONTAL mueve en horizontal (x=${dbl(l.camara.x)})`, l.camara.x !== 0);
    exigir("y no arrastra el eje vertical con él", l.camara.y === yTrasVertical);
    l.camara.poner({ x: 0, y: 0, zoom: 1 });
  }

  await esperar(0.5);
  if (!railDe(l)?.raiz.querySelector('[data-testid="rail-tinta"]')) exigir("el rail tiene grupo de tinta", false);
  else {
    const antes = document.querySelectorAll('[data-testid="rail-desplegable"]').length;
    puntoDeTinta(l);
    exigir("el punto abre las variantes al primer clic", document.querySelectorAll('[data-testid="rail-desplegable"]').length === antes + 1);
  }

  await esperar(0.5);
  limpiar(l);
  l.ponerHerramienta("seleccionar");
  l.cargarDocumento({ schemaVersion: 4, elements: [{ ...crear.textoLibre({ x: -200, y: -30 }, 1, "alinéame", medidorCanvas, 400), id: "T" }] });
  l.seleccion.poner(["T"]);
  l.camara.poner({ x: 0, y: 0, zoom: 1 });
  await esperar(0.5);
  {
    const m = crearMedidor(primitivasCanvas());
    exigir("el texto nuevo nace CENTRADO", l.porId("T")?.align === "center");
    const sec = aplicarTipografia(crear.seccion({ x: -300, y: -300, width: 600, height: 200 }, "hi"), { alineacion: "center" }, m);
    exigir("la sección acepta alineación", sec.textAlign === "center");
    l.editar("alinear", (els) => [aplicarTipografia(els[0], { alineacion: "left" }, m), ...els.slice(1)]);
    exigir("alinear a la izquierda cambia la alineación", l.porId("T")?.align === "left");
    exigir("y el bloque conserva su ancho de columna", el.ancho(l.porId("T")!) >= 380);
  }
  await esperar(0.5);
  l.ponerHerramienta("pen");
  railDe(l)?.cerrarDesplegable();
  puntoDeTinta(l);
  await esperar(0.6);
  paleta: {
    const panel = [...document.querySelectorAll<HTMLElement>('[data-testid="panel-tinta"]')].find((p) => visible(p) && p.getBoundingClientRect().width > 40);
    if (!panel) { exigir("el desplegable del lápiz trae su paleta", false); break paleta; }
    const antes = ajustesTinta().grosor;
    const g = GROSORES_TINTA[2];
    const bg = panel.querySelector<HTMLElement>(`[data-testid="tinta-grosor-${g}"]`);
    if (bg) pulsar(bg);
    exigir(`pulsar un grosor lo elige (${dbl(antes)}→${dbl(ajustesTinta().grosor)})`, ajustesTinta().grosor === g);
    const bc = panel.querySelector<HTMLElement>('[data-testid="tinta-2"]');
    if (bc) pulsar(bc);
    exigir(`y pulsar un color lo elige (${ajustesTinta().color ?? "tema"})`, ajustesTinta().color != null);
    const marcado = (sel: string) => panel.querySelector(`[data-testid^="${sel}"][aria-pressed="true"]`)?.getAttribute("data-testid");
    exigir("la paleta refleja lo elegido", marcado("tinta-grosor-") === `tinta-grosor-${ajustesTinta().grosor}`
      && marcado("tinta-") !== null && panel.querySelector('[data-testid="tinta-2"]')?.getAttribute("aria-pressed") === "true");
  }

  await esperar(0.5);
  dosCajas(l, "connector");
  await esperar(0.5);
  {
    const [a, b] = l.elementos;
    const antes = l.elementos.length;
    arrastrar(l, aVista(l, centroCaja(a)), aVista(l, centroCaja(b)));
    exigir("la HERRAMIENTA de flecha conecta A con B", l.elementos.filter((e) => el.tipo(e) === "connector").length === 1);
    exigir(`y no crea figuras (${antes}→${l.elementos.length})`, l.elementos.length === antes + 1);
    exigir("tras trazar VUELVE la flecha de seleccion", l.herramienta === "seleccionar");
  }

  await esperar(0.6);
  limpiar(l);
  const da = figura("rect", { x: -420, y: -330, width: 300, height: 340 }, 1, "A");
  const db = figura("rect", { x: 40, y: 120, width: 300, height: 360 }, 2, "B");
  l.cargarDocumento({ schemaVersion: 4, elements: [da, db] });
  l.camara.poner({ x: 0, y: 0, zoom: 0.8 });
  l.ponerHerramienta("connector");
  await esperar(0.5);
  diagonal: {
    arrastrar(l, aVista(l, centroCaja(da)), aVista(l, centroCaja(db)));
    const c = l.elementos.find((e) => el.tipo(e) === "connector");
    if (!c) { exigir("en diagonal nace el conector", false); break diagonal; }
    const r = ruta(c);
    let dentro = 0;
    for (let i = 0; i < r.length - 1; i++) {
      const t = { x: Math.min(r[i].x, r[i + 1].x) + 1, y: Math.min(r[i].y, r[i + 1].y) + 1, w: Math.abs(r[i + 1].x - r[i].x) - 2, h: Math.abs(r[i + 1].y - r[i].y) - 2 };
      for (const e of [da, db]) {
        const b = caja(e), bx = b.x + 1, by = b.y + 1, bw = b.width - 2, bh = b.height - 2;
        if (t.x < bx + bw && bx < t.x + t.w && t.y < by + bh && by < t.y + t.h) dentro += 1;
      }
    }
    exigir(`en diagonal, NINGUN tramo entra en una caja (${dentro} invasiones)`, dentro === 0);
  }
  await esperar(0.6);
  {
    const c = figura("rect", { x: -420, y: 180, width: 260, height: 200 }, 3, "C");
    l.editar("tercera", (els) => [...els, c]);
    const conn = l.elementos.find((e) => el.tipo(e) === "connector");
    if (conn) l.seleccion.poner([el.id(conn)]);
    l.redibujar();
  }
  await esperar(0.5);
  reenganche: {
    const conn = l.elementos.find((e) => el.tipo(e) === "connector");
    const ce = [...l.elementos].reverse().find((e) => el.tipo(e) === "shape");
    const fin = ultimo(ruta(conn));
    if (!conn || !ce || !fin) { exigir("hay flecha y hay C", false); break reenganche; }
    const destinoAntes = el.hastaId(conn);
    const b = caja(ce);
    arrastrar(l, aVista(l, fin), aVista(l, { x: b.x + 12, y: b.y + b.height / 2 }));
    const ahora = l.porId(el.id(conn));
    exigir("arrastrar el extremo lo reengancha a C", !!ahora && el.hastaId(ahora) === el.id(ce) && el.hastaId(ahora) !== destinoAntes);
    exigir("y se queda por el lado donde lo soltaste", ahora?.toPort === "w");
    exigir("y no nacio ninguna figura suelta (3)", l.elementos.length === 4);
  }

  await esperar(1.2);
  ponerTinta(tintaUsuario);
  traza(`═══ PRUEBA DE GESTOS: ${k.bien}/${k.pasos} ═══`);
  traza(`sonda final · ${estadoParaSonda(l)}`);
}
