import {
  ALTO_ESPECTRO, ALTO_RECIENTES, Recientes, cajasEspectro, colorEn, hex, pintarEspectro, zona, type Rgb, type Zona,
} from "../barra-contextual";
import { conAlfa, parsearColor, type Tema } from "../tema";
import {
  AMBITO_TINTA, GROSORES_TINTA, TINTAS, ajustesTinta, alCambiarTinta, ponerTinta,
} from "./ajustes";
import { hexARgb } from "./color";
import { h, svgNodo } from "./dom";


const ANCHO = 216, LADO = 20, PASO = 24;
const Y_MUESTRA_ALTO = 44, Y_TINTAS = 54, Y_ESPECTRO = 98;
const Y_GROSORES = Y_ESPECTRO + ALTO_ESPECTRO + 8, Y_RECIENTES = Y_GROSORES + 36;
const ALTO = Y_RECIENTES + ALTO_RECIENTES;
const ALTO_GROSOR = 30;

const GOTA = `<svg viewBox="0 0 24 18" width="24" height="18" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
  <path d="M12,2.6Q15.6,7 16,11A4,4 0 0 1 8,11Q8.4,7 12,2.6Z"/></svg>`;
const DIAGONAL = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5,15L15,5" stroke="var(--sf-lienzo)" stroke-width="1.6" fill="none"/></svg>`;

export function crearPanelTinta(opciones: { marcador: boolean; tema: () => Tema; recientes?: Recientes }): { nodo: HTMLElement; destruir(): void } {
  const recientes = opciones.recientes ?? new Recientes();
  const dpr = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
  const nodo = h("div", { clase: "sfr-panel sfr-tinta", "data-testid": "panel-tinta" });
  const lap = h("div", { clase: "sfr-lap", estilo: `height:${ALTO}px` });
  nodo.append(lap);
  const poner = <T extends HTMLElement>(n: T, x: number, y: number): T => { n.style.left = `${x}px`; n.style.top = `${y}px`; return n; };
  const lienzo = (n: HTMLCanvasElement, w: number, alto: number) => {
    n.width = w * dpr; n.height = alto * dpr;
    n.style.width = `${w}px`; n.style.height = `${alto}px`;
  };

  const muestra = h("canvas", { clase: "sfr-muestra", "data-testid": "tinta-muestra", "aria-label": "Muestra del trazo", role: "img" });
  lienzo(muestra, ANCHO, Y_MUESTRA_ALTO);
  lap.append(poner(muestra, 0, 0));

  const tema0 = opciones.tema();
  const celda = (x: number, y: number, color: string) => {
    const b = poner(h("button", { type: "button", clase: "sfr-cel" }), x, y);
    b.style.background = color;
    return b;
  };

  const botonesTinta = TINTAS.map((c, i) => {
    const b = celda((i % 6) * PASO, Y_TINTAS + Math.floor(i / 6) * PASO, c ?? tema0.tinta);
    b.setAttribute("data-testid", `tinta-${i}`);
    b.setAttribute("aria-label", c ? `Tinta ${c}` : "Tinta del tema (sigue al claro y al oscuro)");
    b.title = c ?? "Del tema";
    if (c === null) b.append(svgNodo(DIAGONAL));
    b.addEventListener("click", () => ponerTinta({ color: c }));
    lap.append(b);
    return [c, b] as const;
  });

  const { cuadro, tono } = cajasEspectro(0, Y_ESPECTRO, ANCHO);
  const arriba = cuadro.y - 5;
  const esp = h("div", { clase: "sfr-esp", role: "group", "aria-label": "Espectro: cuadro de saturación y brillo, y barra de tono" });
  esp.style.height = `${tono.y + tono.h + 5 - arriba}px`;
  const lienzoCuadro = h("canvas", { clase: "sfr-espectro", "data-testid": "tinta-espectro", "aria-label": "Espectro: saturación y brillo" });
  const lienzoTono = h("canvas", { clase: "sfr-espectro", "data-testid": "tinta-tono", "aria-label": "Tono" });
  lienzo(lienzoCuadro, cuadro.w, cuadro.h); lienzo(lienzoTono, tono.w, tono.h);
  poner(lienzoCuadro, 0, cuadro.y - arriba); poner(lienzoTono, 0, tono.y - arriba);
  esp.append(lienzoCuadro, lienzoTono);
  lap.append(poner(esp, 0, arriba));

  const grosores = GROSORES_TINTA.map((g, i) => {
    const d = Math.max(3.5, Math.min(20, 3 + Math.pow(g, 0.66) * 2.3));
    const b = poner(h("button", { type: "button", clase: "sfr-gr", "data-testid": `tinta-grosor-${g}`, "aria-label": `Grosor ${g}`, title: `${g}` },
      h("span", { clase: "sfr-disco", estilo: `width:${d}px;height:${d}px;background:currentColor` })), i * (ANCHO / GROSORES_TINTA.length), Y_GROSORES);
    b.style.width = `${ANCHO / GROSORES_TINTA.length}px`;
    b.addEventListener("click", () => ponerTinta({ grosor: g }));
    lap.append(b);
    return [g, b] as const;
  });

  const rotulo = poner(h("div", { clase: "sfr-rot" }), 1, Y_RECIENTES + 2);
  const gotero = poner(h("button", { type: "button", clase: "sfr-gotero", "data-testid": "tinta-gotero", "aria-label": "Gotero: tomar un color de la pantalla", title: "Gotero" }), ANCHO - 26, Y_RECIENTES - 2);
  gotero.append(svgNodo(GOTA));
  const tus = poner(h("div", { clase: "sfr-rec", "data-testid": "tinta-recientes" }), 0, Y_RECIENTES + 16);
  lap.append(rotulo, gotero, tus);

  const rgbDe = (c: string | null): Rgb => {
    const rgb = c ? hexARgb(c) : null;
    if (rgb) return rgb;
    const p = parsearColor(opciones.tema().tinta);
    return p ? { r: p.r, g: p.g, b: p.b } : { r: 0, g: 0, b: 0 };
  };

  function pintarMuestra() {
    const a = ajustesTinta(), t = opciones.tema(), ctx = muestra.getContext("2d")!;
    const color = a.color ?? t.tinta, g = Math.max(1, Math.min(26, a.grosor));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, ANCHO, Y_MUESTRA_ALTO);
    ctx.beginPath(); ctx.roundRect(0, 0, ANCHO, Y_MUESTRA_ALTO, 10);
    ctx.fillStyle = t.lienzo; ctx.fill();
    ctx.strokeStyle = t.roles.card.trazo.color; ctx.lineWidth = 1; ctx.stroke();

    const capa = opciones.marcador ? document.createElement("canvas") : null;
    if (capa) { capa.width = ANCHO * dpr; capa.height = Y_MUESTRA_ALTO * dpr; }
    const cc = capa ? capa.getContext("2d")! : ctx;
    if (capa) cc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x0 = 16, x1 = ANCHO - 16, pasos = Math.max(60, Math.floor((x1 - x0) / Math.max(0.6, g * 0.22)));
    cc.fillStyle = color;
    for (let k = 0; k < pasos; k++) {
      const u = k / (pasos - 1), x = x0 + (x1 - x0) * u;
      const w = Math.max(1.2, g * (0.28 + 0.72 * Math.pow(Math.sin(u * Math.PI), 0.45)));
      const y = Y_MUESTRA_ALTO / 2 + Math.sin(u * Math.PI * 1.6 - 0.5) * 7;
      cc.beginPath(); cc.arc(x, y, w / 2, 0, Math.PI * 2); cc.fill();
    }
    if (capa) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.42; ctx.drawImage(capa, 0, 0); ctx.restore(); }

    const etq = Number.isInteger(g) ? g.toFixed(0) : g.toFixed(1);
    ctx.font = `700 10px ${getComputedStyle(nodo).getPropertyValue("--sf-mono") || "monospace"}`;
    ctx.textBaseline = "top";
    const w = ctx.measureText(etq).width, px = ANCHO - w - 10 - 16;
    ctx.beginPath(); ctx.roundRect(px, 5, w + 10, 15, 5);
    ctx.fillStyle = conAlfa(t.roles.card.relleno, 0.9); ctx.fill();
    ctx.fillStyle = t.pieTexto; ctx.fillText(etq, px + 5, 7);
  }

  function pintarEspectroActual() {
    const a = ajustesTinta();
    pintarEspectro({ cuadro: lienzoCuadro, tono: lienzoTono }, cuadro, tono, rgbDe(a.color), a.color !== null, opciones.tema(), dpr);
  }

  function pintarRecientes() {
    tus.replaceChildren();
    const l = recientes.lista(AMBITO_TINTA);
    rotulo.textContent = l.length === 0 ? "TUS COLORES · elige del cuadro" : "TUS COLORES";
    l.forEach((c, i) => {
      const b = celda(i * PASO, 0, c);
      b.setAttribute("data-testid", `tinta-reciente-${i}`);
      b.setAttribute("aria-label", `Color guardado ${c}`);
      b.title = c;
      b.setAttribute("aria-pressed", String(ajustesTinta().color?.toLowerCase() === c.toLowerCase()));
      b.addEventListener("click", () => ponerTinta({ color: c }));
      tus.append(b);
    });
  }

  function marcar() {
    const a = ajustesTinta(), viva = a.color ?? opciones.tema().tinta;
    for (const [c, b] of botonesTinta) b.setAttribute("aria-pressed", String(c === a.color));
    for (const [g, b] of grosores) { b.setAttribute("aria-pressed", String(Math.abs(a.grosor - g) < 0.01)); b.style.color = viva; }
    for (const b of Array.from(tus.children) as HTMLElement[]) b.setAttribute("aria-pressed", String(a.color?.toLowerCase() === b.title.toLowerCase()));
    pintarMuestra(); pintarEspectroActual();
  }

  let viva: Zona | null = null;
  const local = (ev: PointerEvent) => {
    const r = lap.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const elegir = (ev: PointerEvent, z: Zona) => {
    const p = local(ev), a = ajustesTinta();
    ponerTinta({ color: hex(colorEn(p.x, p.y, z, cuadro, tono, rgbDe(a.color), a.color !== null)) });
  };
  esp.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const p = local(ev), z = zona(p.x, p.y, cuadro, tono);
    if (!z) return;
    ev.preventDefault();
    viva = z;
    esp.setPointerCapture(ev.pointerId);
    elegir(ev, z);
  });
  esp.addEventListener("pointermove", (ev) => { if (viva) elegir(ev, viva); });
  const soltar = () => {
    if (!viva) return;
    viva = null;
    const c = ajustesTinta().color;
    if (c) { recientes.recordar(c, AMBITO_TINTA); pintarRecientes(); marcar(); }
  };
  esp.addEventListener("pointerup", soltar);
  esp.addEventListener("pointercancel", soltar);

  const GoteroSistema = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
  if (!GoteroSistema) gotero.setAttribute("disabled", "");
  gotero.addEventListener("click", async () => {
    if (!GoteroSistema) return;
    try {
      const { sRGBHex } = await new GoteroSistema().open();
      ponerTinta({ color: sRGBHex }); recientes.recordar(sRGBHex, AMBITO_TINTA); pintarRecientes(); marcar();
    } catch { }
  });

  pintarRecientes(); marcar();
  const quitar = alCambiarTinta(marcar);
  return { nodo, destruir: quitar };
}
