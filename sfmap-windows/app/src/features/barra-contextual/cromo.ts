import { conAlfa, mezclar, type Tema } from "../tema";
import { interiorDe } from "./iconos";


export const RADIO = 14;
export const RADIO_CHICO = 9;
export const AIRE_CROMO = 14;
export const clampEscalaUI = (s: number) => Math.min(1.6, Math.max(0.7, s));
export function fuenteQueCabe(ancho: (tam: number) => number, maximo: number, desde: number, hasta: number): number {
  for (let tam = desde; tam > hasta; tam -= 0.5) if (ancho(tam) <= maximo) return tam;
  return hasta;
}
export const clampAnchoLateral = (w: number) => Math.min(480, Math.max(220, w));

const FUENTE = `Montserrat,"Helvetica Neue",Arial,sans-serif`;
const MONO = `"JetBrains Mono",ui-monospace,Consolas,monospace`;

export function variablesDe(t: Tema): Record<string, string> {
  const oscuro = t.nombre === "oscuro";
  const c = t.cromo;
  const card = t.roles.card.trazo.color;
  return {
    "--sf-fuente": FUENTE,
    "--sf-mono": MONO,
    "--sf-acento": t.acento,
    "--sf-acento-suave": c.acentoSuave,
    "--sf-texto": t.cuerpoTexto,
    "--sf-pie": t.pieTexto,
    "--sf-lienzo": t.lienzo,
    "--sf-trazo": card,
    "--sf-trazo-70": conAlfa(card, 0.7),
    "--sf-card-relleno": t.roles.card.relleno,
    "--sf-hover": c.hover,
    "--sf-riesgo": t.roles.risk.trazo.color,
    "--sf-bisel-top": c.bisel.top,
    "--sf-bisel-mid": c.bisel.mid,
    "--sf-bisel-bot": c.bisel.bot,
    "--sf-bisel-borde": c.bisel.borde,
    "--sf-bisel-filo": c.bisel.filoAlto,
    "--sf-bisel-rim": c.bisel.rim,
    "--sf-filo-surco": c.filoSurco,
    "--sf-barra-fondo": oscuro ? "rgb(36,36,36)" : "#ffffff",
    "--sf-barra-borde": conAlfa(t.cuerpoTexto, 0.1),
    "--sf-sombra-op": oscuro ? "0.55" : "0.20",
    "--sf-sombra-blur": oscuro ? "26px" : "30px",
    "--sf-globo-fondo": c.globo.fondo,
    "--sf-globo-letra": c.globo.letra,
    "--sf-globo-tecla": c.globo.tecla,
    "--sf-visor-linea": oscuro ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.11)",
    "--sf-canto": oscuro ? "0.42" : "0.075",
  };
}

export function aplicarVariables(n: HTMLElement, t: Tema): void {
  for (const [k, v] of Object.entries(variablesDe(t))) n.style.setProperty(k, v);
  n.dataset.tema = t.nombre;
}

export const CSS = `
.sf-raiz{position:absolute;inset:0;pointer-events:none;z-index:30;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sf-raiz,.sf-raiz *{box-sizing:border-box}
.sf-raiz [hidden]{display:none!important}

/* ── superficies (Estilo.swift:119-173, 241-281) ── */
.sf-tarjeta{position:absolute;pointer-events:auto;border-radius:11px;border:1px solid var(--sf-bisel-borde);
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);
  box-shadow:inset 0 1px 0 var(--sf-bisel-filo),inset 0 2px 0 var(--sf-bisel-rim),0 7px var(--sf-sombra-blur) rgba(0,0,0,var(--sf-sombra-op))}
.sf-pozo{background:linear-gradient(to bottom,var(--sf-bisel-bot) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-top) 100%)!important;
  box-shadow:inset 0 -1px 0 var(--sf-bisel-filo)!important}
.sf-visor{border-radius:7px;border:1px solid var(--sf-bisel-borde);box-shadow:inset 0 1px 0 var(--sf-visor-linea)}
.sf-canto{position:absolute;inset:0;pointer-events:none;
  background:
   linear-gradient(to bottom,rgba(0,0,0,calc(var(--sf-canto)*1)),rgba(0,0,0,0) 11px) top/100% 11px no-repeat,
   linear-gradient(to right,rgba(0,0,0,calc(var(--sf-canto)*.85)),rgba(0,0,0,0) 11px) left/11px 100% no-repeat,
   linear-gradient(to top,rgba(0,0,0,calc(var(--sf-canto)*.26)),rgba(0,0,0,0) 11px) bottom/100% 11px no-repeat,
   linear-gradient(to left,rgba(0,0,0,calc(var(--sf-canto)*.26)),rgba(0,0,0,0) 11px) right/11px 100% no-repeat}

/* ── botones planos (Estilo.swift:432-600) ── */
.sf-boton{appearance:none;border:0;margin:0;padding:0;background:transparent;color:var(--sf-texto);font:500 12px/1 var(--sf-fuente);
  height:32px;min-width:32px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:6px;
  cursor:default;flex:none;position:relative;outline:none;-webkit-tap-highlight-color:transparent}
.sf-boton--texto{padding:0 12px}
.sf-boton--mixto{padding:0 6px 0 0;gap:4px;justify-content:flex-start}
.sf-boton--mixto>:first-child{margin-left:-1px}
.sf-boton:hover{background:var(--sf-hover)}
.sf-boton:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sf-boton.sf-activo,.sf-boton[aria-pressed="true"],.sf-boton[aria-expanded="true"]{background:var(--sf-hover);border-radius:5px;color:var(--sf-acento)}
.sf-boton[data-informativo]{pointer-events:auto}
.sf-boton svg{flex:none;display:block}
/* punto de variantes: 3 px, en la esquina inferior derecha (maxX-10.5, maxY-10.5); el clic de 18x18 lo cablea quien lo use (Estilo.swift:622, 658-666) */
.sf-boton[data-variantes]::after{content:"";position:absolute;right:7.5px;bottom:7.5px;width:3px;height:3px;border-radius:50%;background:var(--sf-pie);opacity:.55;pointer-events:none}
.sf-boton[data-variantes].sf-activo::after{background:var(--sf-acento);opacity:.85}
.sf-boton--fila{justify-content:flex-start;width:100%;border-radius:9px}
.sf-boton--peligro,.sf-boton--peligro:hover{color:var(--sf-riesgo)}
.sf-boton--primario{background:var(--sf-acento);color:#fff;font-weight:700;justify-content:center}
.sf-boton--primario:hover{background:var(--sf-acento);filter:brightness(1.08)}
.sf-muestra{display:block;flex:none}

/* ── barra ── */
.sf-barra{position:absolute;display:flex;align-items:center;height:42px;padding:0 5px;gap:1px;border-radius:8px;
  background:var(--sf-barra-fondo);border:1px solid var(--sf-barra-borde);box-shadow:0 2px 10px rgba(0,0,0,.10);
  pointer-events:auto;white-space:nowrap;user-select:none;-webkit-user-select:none}
.sf-sep{flex:none;width:7px;height:20px;position:relative}
.sf-sep::before{content:"";position:absolute;left:3px;top:0;width:1px;height:20px;background:var(--sf-trazo-70)}
.sf-etq{flex:none;font:600 12px/1 var(--sf-fuente);color:var(--sf-pie);padding:0 6px}
.sf-tamano{flex:none;position:relative;width:58px;height:28px}
.sf-tamano input{position:absolute;left:0;top:5px;width:38px;height:19px;padding:0;margin:0;border:0;background:transparent;outline:none;
  text-align:center;font:500 12px/19px var(--sf-fuente);color:var(--sf-texto)}
.sf-tamano input::placeholder{color:var(--sf-pie)}
.sf-tamano .sf-boton{position:absolute;left:38px;width:20px;height:15px;min-width:0;border-radius:5px}
.sf-tamano .sf-sube{top:-1px}.sf-tamano .sf-baja{top:14px}
.sf-campo{flex:none;width:104px;height:28px;padding:0 8px;margin:0;border-radius:7px;background:var(--sf-lienzo);border:1px solid var(--sf-trazo);
  outline:none;font:600 12px/1 var(--sf-fuente);color:var(--sf-texto)}
.sf-campo:focus{border-color:var(--sf-acento)}
.sf-campo::placeholder{color:var(--sf-pie)}

/* ── paneles ── */
.sf-rotulo{position:absolute;font:700 10px/13px var(--sf-fuente);color:var(--sf-pie);text-transform:uppercase;white-space:nowrap;pointer-events:none}
.sf-nota{position:absolute;font:500 10px/1.25 var(--sf-fuente);color:var(--sf-pie)}
.sf-entrada{position:absolute;margin:0;padding:0 10px;border-radius:8px;background:var(--sf-lienzo);border:1px solid var(--sf-trazo);outline:none;
  font:500 12px/1 var(--sf-fuente);color:var(--sf-texto)}
.sf-entrada:focus{border-color:var(--sf-acento)}

/* ── paleta, espectro, recientes (BarraContextual.swift:124-420) ── */
.sf-paleta{position:absolute}
.sf-casilla{position:absolute;width:24px;height:24px;padding:0;margin:0;appearance:none;background:var(--sf-card-relleno);border:1px solid var(--sf-trazo);
  border-radius:7px;outline:none;cursor:default;overflow:visible}
.sf-casilla::after{content:"";position:absolute;inset:-3px}
.sf-casilla--redonda{border-radius:12px}
/* 2.5 px de acento: 1 px de borde + 1.5 de anillo interior (Chrome redondea los bordes a pixeles enteros) */
.sf-casilla[aria-pressed="true"]{border-color:var(--sf-acento);box-shadow:inset 0 0 0 1.5px var(--sf-acento)}
.sf-casilla:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sf-casilla--tema svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.sf-div{position:absolute;left:27px;top:2px;width:1px;height:20px;background:var(--sf-trazo)}
.sf-rot9{position:absolute;font:700 9px/12px var(--sf-fuente);letter-spacing:.5px;color:var(--sf-pie);white-space:nowrap;pointer-events:none}
.sf-espectro{position:absolute;touch-action:none}
.sf-espectro canvas{position:absolute;left:0;display:block}
.sf-exacto{position:absolute;height:24px;border-radius:7px;background:var(--sf-lienzo);border:1px solid var(--sf-trazo)}
.sf-exacto input{position:absolute;left:7px;top:3px;width:calc(100% - 9px);height:17px;margin:0;padding:0;border:0;background:transparent;outline:none;
  font:600 11px/17px var(--sf-mono);color:var(--sf-texto)}
.sf-exacto:focus-within{border-color:var(--sf-acento)}
.sf-gotero{position:absolute;width:28px;height:24px;padding:0;margin:0;appearance:none;border-radius:7px;background:var(--sf-lienzo);
  border:1px solid var(--sf-trazo);color:var(--sf-texto);display:flex;align-items:center;justify-content:center;outline:none}
.sf-gotero:disabled{opacity:.4}
.sf-gotero:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}

/* ── deslizador propio (BarraContextual.swift:59-115) ── */
.sf-desliz{position:absolute;height:20px;touch-action:none;outline:none;cursor:default}
.sf-desliz .riel{position:absolute;left:7px;right:7px;top:8px;height:4px;border-radius:2px;background:var(--sf-trazo)}
.sf-desliz .lleno{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--sf-acento)}
.sf-desliz .boton{position:absolute;top:3.5px;width:13px;height:13px;margin-left:-6.5px;border-radius:50%;background:var(--sf-card-relleno);border:2px solid var(--sf-acento)}
.sf-desliz:focus-visible .boton{box-shadow:0 0 0 3px var(--sf-acento-suave)}
.sf-tit{position:absolute;font:600 11px/14px var(--sf-fuente);color:var(--sf-pie);white-space:nowrap}

/* ── globo propio: sale al instante, a la derecha del boton (Estilo.swift:668-715) ── */
.sf-globo{position:absolute;pointer-events:none;height:26px;border-radius:7px;padding:0 9px;display:flex;align-items:center;gap:7px;white-space:nowrap;
  background:var(--sf-globo-fondo);color:var(--sf-globo-letra);font:600 11.5px/1 var(--sf-fuente);box-shadow:0 2px 7px rgba(0,0,0,.28);z-index:5}
.sf-globo kbd{font:700 10px/15px var(--sf-fuente);min-width:16px;padding:0 5px;text-align:center;border-radius:4px;background:var(--sf-globo-tecla)}

/* ── icono biselado: tres estampas del glifo (Estilo.swift:332-420) ── */
.sf-icono-bisel{position:relative;display:inline-block;width:18px;height:18px;flex:none}
.sf-icono-bisel>span{position:absolute;inset:0;-webkit-mask:var(--sf-mascara) center/contain no-repeat;mask:var(--sf-mascara) center/contain no-repeat}
.sf-icono-bisel .sombra{transform:translateY(1px);background:var(--sf-b-sombra)}
.sf-icono-bisel .luz{transform:translateY(-1px);background:var(--sf-b-luz)}
.sf-icono-bisel .cuerpo{background:linear-gradient(to bottom,var(--sf-b-arriba),var(--sf-b-abajo))}
`;

let instalado = false;
export function instalarCromo(doc: Document = document): void {
  if (instalado && doc.getElementById("sf-cromo-css")) return;
  const s = doc.createElement("style");
  s.id = "sf-cromo-css";
  s.textContent = CSS;
  doc.head.appendChild(s);
  instalado = true;
}

export function iconoBisel(nombre: string, t: Tema, tinte?: string, lado = 18): HTMLElement {
  const oscuro = t.nombre === "oscuro";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.6" ` +
    `stroke-linecap="round" stroke-linejoin="round" color="#000">${interiorDe(nombre).replace(/currentColor/g, "#000")}</svg>`;
  const mascara = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const arriba = tinte ? mezclar(tinte, 0.32, "#ffffff") : oscuro ? "#F7F7F9" : "#7A7B86";
  const abajo = tinte ? mezclar(tinte, 0.24, "#000000") : oscuro ? "#A2A3B0" : "#4A4B55";
  const n = document.createElement("span");
  n.className = "sf-icono-bisel";
  n.style.width = n.style.height = `${lado}px`;
  n.style.setProperty("--sf-mascara", mascara);
  n.style.setProperty("--sf-b-sombra", `rgba(0,0,0,${oscuro ? 0.6 : 0.26})`);
  n.style.setProperty("--sf-b-luz", `rgba(255,255,255,${oscuro ? 0.5 : 0.88})`);
  n.style.setProperty("--sf-b-arriba", arriba);
  n.style.setProperty("--sf-b-abajo", abajo);
  for (const c of ["sombra", "luz", "cuerpo"]) { const s = document.createElement("span"); s.className = c; n.append(s); }
  n.setAttribute("aria-hidden", "true");
  return n;
}
