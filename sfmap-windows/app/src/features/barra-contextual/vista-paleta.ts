import { parsearColor, type Tema } from "../tema";
import { h, svgNodo } from "./dom";
import {
  ALTO, ALTO_RECIENTES, cajasEspectro, colorEn, hex, leer, rgba, zona, type Caja, type Recientes, type Rgb, type Zona,
} from "./espectro";
import { MARCA, SIN_COLOR, type Muestra } from "./paletas";
import { pintarEspectro } from "./pintar-espectro";


export const UTIL = 6 * 30 - 6;
export const ANCHO_PALETA = 6 * 30;

export function altoPaleta(n: number, conMarca: boolean, conEspectro = true, conRecientes = true): number {
  return (conMarca ? 34 : 0) + Math.ceil(n / 6) * 30 + (conEspectro ? ALTO + 32 : 0) + (conRecientes ? ALTO_RECIENTES : 0);
}

export interface OpcionesPaleta {
  tema: Tema;
  muestras: readonly Muestra[];
  valor: string | null;
  recientes: Recientes;
  ambito: string;
  redondo?: boolean;
  conMarca?: boolean;
  efectivo?: string;
  alfa?: number;
  puntoNuevo?: { x: number; y: number };
  alElegir: (c: string | null) => void;
  alAbrirGesto?: () => void;
  alCerrarGesto?: () => void;
}

export interface VistaPaleta {
  el: HTMLElement;
  alto: number;
  poner(valor: string | null): void;
  escribir(crudo: string): boolean;
  colorEn(px: number, py: number): string | null;
  readonly cajaCuadro: Caja;
  readonly cajaTono: Caja;
}

const rgbDe = (c: string | undefined | null): Rgb | null => {
  const p = c ? parsearColor(c) : null;
  return p ? { r: p.r, g: p.g, b: p.b } : null;
};

export function crearPaleta(o: OpcionesPaleta): VistaPaleta {
  const conMarca = o.conMarca ?? true;
  const redondo = o.redondo ?? false;
  const puntoNuevo = o.puntoNuevo ?? { x: 0.85, y: 0.15 };
  const yEsp = (conMarca ? 34 : 0) + Math.ceil(o.muestras.length / 6) * 30;
  const { cuadro, tono } = cajasEspectro(0, yEsp, UTIL);
  const yExacto = yEsp + ALTO + 8;
  const yRecientes = yEsp + ALTO + 32;
  const alto = altoPaleta(o.muestras.length, conMarca);
  let valor = o.valor;
  let zonaViva: Zona | null = null;

  const raiz = h("div", { clase: "sf-paleta", "data-testid": `paleta-${o.ambito}`, role: "group", "aria-label": `Paleta de ${o.ambito}` });
  Object.assign(raiz.style, { left: "0", top: "0", width: `${ANCHO_PALETA}px`, height: `${alto}px` });

  const casillas: { b: HTMLButtonElement; m: Muestra }[] = [];
  const casilla = (m: Muestra, x: number, y: number, ambito = "muestra") => {
    const b = h("button", {
      type: "button", clase: `sf-casilla${redondo ? " sf-casilla--redonda" : ""}${m.color === null ? " sf-casilla--tema" : ""}`,
      "aria-label": m.etiqueta, title: undefined, "data-testid": `paleta-${o.ambito}-${m.id}`, "data-ambito": ambito,
    });
    Object.assign(b.style, { left: `${x}px`, top: `${y}px` });
    if (m.color !== null) b.style.background = m.color;
    if (m.color === null) {
      b.append(svgNodo(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5,19L19,5" stroke="var(--sf-pie)" stroke-width="2" fill="none"/></svg>`));
    }
    b.addEventListener("pointerdown", (ev) => ev.preventDefault());
    b.addEventListener("click", () => {
      valor = m.color;
      pintarEstado();
      o.alElegir(m.color);
    });
    casillas.push({ b, m });
    raiz.append(b);
    return b;
  };

  if (conMarca) {
    casilla(SIN_COLOR, 0, 0, "tema");
    MARCA.forEach((m, i) => casilla(m, 33 + i * 30, 0, "marca"));
    raiz.append(h("div", { clase: "sf-div" }));
    raiz.append(h("div", { clase: "sf-rot9", estilo: `left:${33 + MARCA.length * 30 + 2}px;top:7px` }, "MARCA"));
  }
  const y0 = conMarca ? 34 : 0;
  o.muestras.forEach((m, i) => casilla(m, (i % 6) * 30, y0 + Math.floor(i / 6) * 30));

  const esp = h("div", { clase: "sf-espectro", "data-testid": `espectro-${o.ambito}`, role: "group", "aria-label": "Espectro: cuadro de saturación y brillo, y barra de tono" });
  Object.assign(esp.style, { left: "0", top: `${cuadro.y - 5}px`, width: `${UTIL}px`, height: `${tono.y + tono.h + 5 - (cuadro.y - 5)}px` });
  const dpr = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
  const lienzoCuadro = h("canvas", { "data-testid": `espectro-${o.ambito}-cuadro` });
  const lienzoTono = h("canvas", { "data-testid": `espectro-${o.ambito}-tono` });
  const fijar = (c: HTMLCanvasElement, caja: Caja) => {
    c.width = caja.w * dpr; c.height = caja.h * dpr;
    Object.assign(c.style, { top: `${caja.y - (cuadro.y - 5)}px`, width: `${caja.w}px`, height: `${caja.h}px` });
  };
  fijar(lienzoCuadro, cuadro); fijar(lienzoTono, tono);
  esp.append(lienzoCuadro, lienzoTono);
  raiz.append(esp);

  const baseRgb = (): Rgb => rgbDe(valor) ?? rgbDe(o.efectivo) ?? rgbDe(o.tema.cuerpoTexto) ?? { r: 0, g: 0, b: 0 };

  const dibujarEspectro = () => pintarEspectro({ cuadro: lienzoCuadro, tono: lienzoTono }, cuadro, tono, baseRgb(), valor !== null, o.tema, dpr);

  const campoHex = h("input", {
    type: "text", spellcheck: "false", autocomplete: "off", "aria-label": "Color exacto (hex o rgba)", "data-testid": `hex-${o.ambito}`,
  }) as HTMLInputElement;
  campoHex.value = valor ?? "";
  const exacto = h("div", { clase: "sf-exacto" }, campoHex);
  Object.assign(exacto.style, { left: "0", top: `${yExacto}px`, width: `${UTIL - 34}px` });
  const soporta = typeof globalThis !== "undefined" && "EyeDropper" in globalThis;
  const gotero = h("button", {
    type: "button", clase: "sf-gotero", "aria-label": "Gotero: tomar un color de la pantalla", "data-testid": `gotero-${o.ambito}`,
    disabled: soporta ? undefined : true,
  });
  Object.assign(gotero.style, { left: `${UTIL - 28}px`, top: `${yExacto}px` });
  gotero.append(svgNodo(`<svg viewBox="0 0 28 24" width="28" height="24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
    <path d="M14,6.9Q18.1,8 18.5,14.2A4.5,4.5 0 1 1 9.5,14.2Q9.9,8 14,6.9Z"/></svg>`));
  gotero.addEventListener("pointerdown", (ev) => ev.preventDefault());
  raiz.append(exacto, gotero);

  const etqRec = h("div", { clase: "sf-rot9", estilo: `left:1px;top:${yRecientes + 2}px` });
  raiz.append(etqRec);
  const filaRec = h("div", { clase: "sf-filarec", estilo: `position:absolute;left:0;top:${yRecientes + 16}px;width:${UTIL}px;height:24px` });
  raiz.append(filaRec);

  function pintarRecientes() {
    const l = o.recientes.lista(o.ambito);
    etqRec.textContent = l.length === 0 ? "TUS COLORES · elige del cuadro" : "TUS COLORES";
    filaRec.replaceChildren();
    l.forEach((c, i) => {
      const b = h("button", {
        type: "button", clase: `sf-casilla${redondo ? " sf-casilla--redonda" : ""}`, "aria-label": `Color reciente ${c}`,
        "data-testid": `reciente-${o.ambito}-${i}`, "data-valor": c,
      });
      Object.assign(b.style, { left: `${i * 30}px`, top: "0", background: c });
      b.setAttribute("aria-pressed", String(valor === c));
      b.addEventListener("pointerdown", (ev) => ev.preventDefault());
      b.addEventListener("click", () => { valor = c; pintarEstado(); o.alElegir(c); });
      filaRec.append(b);
    });
  }

  function pintarEstado() {
    for (const { b, m } of casillas) b.setAttribute("aria-pressed", String(valor === m.color));
    for (const b of Array.from(filaRec.children) as HTMLElement[]) b.setAttribute("aria-pressed", String(b.dataset.valor === valor));
    campoHex.value = valor ?? "";
    dibujarEspectro();
  }

  const texto = (c: Rgb) => (o.alfa !== undefined ? rgba(c, o.alfa) : hex(c));

  const colorDe = (px: number, py: number, z: Zona): string =>
    texto(colorEn(px, py, z, cuadro, tono, baseRgb(), valor !== null, puntoNuevo));

  function escribir(crudo: string): boolean {
    const c = leer(crudo);
    if (!c) return false;
    const t = texto(c);
    valor = t;
    pintarEstado();
    o.alElegir(t);
    o.recientes.recordar(t, o.ambito);
    pintarRecientes();
    return true;
  }
  const alConfirmar = () => {
    if (campoHex.value.trim() === (valor ?? "")) return;
    if (!escribir(campoHex.value)) campoHex.value = valor ?? "";
  };
  campoHex.addEventListener("change", alConfirmar);
  campoHex.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter") { ev.preventDefault(); alConfirmar(); campoHex.blur(); }
  });

  gotero.addEventListener("click", async () => {
    try {
      const ED = (globalThis as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
      const r = await new ED().open();
      const c = leer(r.sRGBHex);
      if (c) escribir(hex(c));
    } catch { }
  });

  const local = (ev: PointerEvent) => {
    const r = raiz.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  esp.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const p = local(ev);
    const z = zona(p.x, p.y, cuadro, tono);
    if (!z) return;
    ev.preventDefault();
    zonaViva = z;
    esp.setPointerCapture(ev.pointerId);
    o.alAbrirGesto?.();
    valor = colorDe(p.x, p.y, z);
    pintarEstado();
    o.alElegir(valor);
  });
  esp.addEventListener("pointermove", (ev) => {
    if (!zonaViva) return;
    const p = local(ev);
    valor = colorDe(p.x, p.y, zonaViva);
    pintarEstado();
    o.alElegir(valor);
  });
  const soltar = () => {
    if (!zonaViva) return;
    zonaViva = null;
    if (valor !== null && !o.muestras.some((m) => m.color === valor)) {
      o.recientes.recordar(valor, o.ambito);
      pintarRecientes();
    }
    o.alCerrarGesto?.();
  };
  esp.addEventListener("pointerup", soltar);
  esp.addEventListener("pointercancel", soltar);

  pintarRecientes();
  pintarEstado();
  return {
    el: raiz, alto,
    poner(v) { valor = v; pintarEstado(); },
    escribir,
    colorEn(px, py) {
      const z = zona(px, py, cuadro, tono);
      return z ? colorDe(px, py, z) : null;
    },
    cajaCuadro: cuadro,
    cajaTono: tono,
  };
}
