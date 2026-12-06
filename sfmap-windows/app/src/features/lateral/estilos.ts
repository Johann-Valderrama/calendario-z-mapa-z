import { aplicarVariables, instalarCromo } from "../barra-contextual";
import { temaDe } from "../tema";


export const ALTO_BANDA = 52;

export const CSS = `
.sfl-capa{position:absolute;inset:0;pointer-events:none;z-index:40;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfl-capa,.sfl-capa *{box-sizing:border-box}
.sfl-capa [hidden]{display:none!important}
.sfl-modal{position:absolute;inset:0;pointer-events:none;z-index:60;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfl-modal,.sfl-modal *{box-sizing:border-box}

/* El rail y el minimapa se corren a la derecha del panel (main.swift:709-714): el panel publica su ancho en --sf-lateral-ancho. */
.sf-rail{left:calc(var(--sf-lateral-ancho,0px) + 12px)!important}

/* ── la placa: el panel a ras de la ventana, de la franja para abajo (Lateral.swift:477-486) ── */
.sfl-panel{position:absolute;left:0;top:${ALTO_BANDA}px;bottom:0;width:var(--sfl-ancho,300px);pointer-events:auto;display:flex;flex-direction:column;
  user-select:none;-webkit-user-select:none;
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);
  box-shadow:inset 0 1px 0 var(--sf-bisel-filo)}
.sfl-filo{position:absolute;right:0;top:0;bottom:0;width:1px;background:var(--sf-bisel-borde);pointer-events:none}
.sfl-cabeza{flex:none;position:relative;height:42px;margin:0 14px}
.sfl-titulo{appearance:none;position:absolute;left:1px;top:14px;height:16px;max-width:calc(100% - 66px);margin:0;padding:0;border:0;background:transparent;
  font:700 9.5px/16px var(--sf-mono);letter-spacing:1.6px;color:var(--sf-pie);cursor:default;text-align:left;outline:none;white-space:nowrap}
.sfl-titulo[data-volver]{color:var(--sf-acento)}
.sfl-titulo:focus-visible{box-shadow:0 0 0 2px var(--sf-acento);border-radius:3px}
.sfl-botones{position:absolute;right:0;top:4px;display:flex;gap:2px}
.sfl-boton{width:26px;height:26px;min-width:26px;border-radius:7px}

/* ── el buscador, hundido: lo que se hunde se llena (Lateral.swift:73-153) ── */
.sfl-buscador{flex:none;position:relative;height:28px;margin:0 14px;border-radius:8px;border:1px solid var(--sf-bisel-borde);
  background:linear-gradient(to bottom,var(--sf-bisel-bot) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-top) 100%);
  box-shadow:inset 0 -1px 0 var(--sf-bisel-filo)}
.sfl-buscador:focus-within{border-color:var(--sf-acento);box-shadow:inset 0 0 0 .5px var(--sf-acento)}
.sfl-buscador .sfl-lupa{position:absolute;left:7px;top:5px;pointer-events:none}
.sfl-buscador input{position:absolute;left:26px;right:26px;top:4px;height:18px;margin:0;padding:0;border:0;background:transparent;outline:none;
  font:500 12px/18px var(--sf-fuente);color:var(--sfl-titulo);user-select:text;-webkit-user-select:text}
.sfl-buscador input::placeholder{color:var(--sf-pie);opacity:.9}
.sfl-buscador .sfl-limpiar{position:absolute;right:2px;top:3px;width:20px;height:20px;min-width:20px;border-radius:6px}

/* ── la lista ── */
.sfl-lista{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;margin:14px 6px 8px 6px;padding:4px 0 10px;scrollbar-width:thin;scrollbar-color:var(--sf-bisel-borde) transparent}
.sfl-lista::-webkit-scrollbar{width:8px}
.sfl-lista::-webkit-scrollbar-thumb{background:var(--sf-bisel-borde);border-radius:4px}
.sfl-fila{position:relative;display:flex;align-items:center;min-width:0;margin-bottom:1px;border-radius:7px;cursor:default;outline:none}
.sfl-fila:hover{background:var(--sf-hover)}
.sfl-fila:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfl-fila[aria-selected="true"]{background:var(--sfl-activa)}
.sfl-fila[aria-selected="true"]::before{content:"";position:absolute;left:1px;top:4.5px;bottom:4.5px;width:3px;border-radius:1.5px;background:var(--sfl-oro)}
.sfl-fila.sfl-lote{background:var(--sf-acento-suave)}
.sfl-fila.sfl-soltar{background:var(--sf-acento-suave);box-shadow:inset 0 0 0 2px var(--sf-acento)}
.sfl-fila--pagina{height:28px}
.sfl-fila--carpeta{height:30px}
.sfl-fila--espacio{height:36px}
.sfl-fila--rotulo{height:30px;align-items:flex-start;margin:0}
.sfl-fila--rotulo:hover{background:transparent}
.sfl-fila--rotulo .sfl-rotulo{margin:8px 0 0 11px;font:700 9px/14px var(--sf-mono);letter-spacing:1.4px;color:var(--sf-pie);white-space:nowrap}
.sfl-fila--rotulo::after{content:"";position:absolute;left:8px;right:8px;top:26px;height:2px;border-top:1px solid var(--sf-bisel-borde);border-bottom:1px solid var(--sf-filo-surco)}
.sfl-fila--etiqueta{height:24px;margin:0;font:500 11.5px/16px var(--sf-fuente);color:var(--sf-pie)}
.sfl-fila--etiqueta:hover{background:transparent}
.sfl-ico{flex:none;display:inline-flex;width:18px;height:18px}
.sfl-ico .sf-icono-bisel{display:block}
.sfl-chevron{flex:none;display:inline-flex;width:16px;height:16px}
.sfl-nombre{flex:1;min-width:0;overflow:hidden;white-space:nowrap;font:500 12.5px/17px var(--sf-fuente);color:var(--sf-texto)}
.sfl-fila--pagina[aria-selected="true"] .sfl-nombre{font-weight:700;color:var(--sfl-oro)}
.sfl-fila--carpeta .sfl-nombre{font-weight:600}
.sfl-fila--espacio .sfl-nombre{font:600 13.5px/18px var(--sf-fuente);color:var(--sfl-titulo)}
.sfl-cuenta{flex:none;width:34px;margin-right:12px;text-align:right;font:600 10px/14px var(--sf-mono);letter-spacing:.6px;color:var(--sf-pie)}
.sfl-mas{flex:none;appearance:none;width:22px;height:22px;min-width:22px;margin-right:4px;padding:0;border:0;border-radius:6px;background:transparent;
  color:var(--sf-pie);display:inline-flex;align-items:center;justify-content:center;opacity:0;outline:none}
.sfl-fila:hover .sfl-mas,.sfl-fila:focus-within .sfl-mas,.sfl-mas:focus-visible{opacity:1}
.sfl-mas:hover{background:var(--sf-hover);color:var(--sf-texto)}
.sfl-mas:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfl-edicion{flex:1;min-width:0;height:22px;margin:0 8px 0 0;padding:0 6px;border-radius:5px;border:1px solid var(--sf-acento);background:var(--sf-lienzo);outline:none;
  font:600 12.5px/20px var(--sf-fuente);color:var(--sfl-titulo);user-select:text;-webkit-user-select:text}

/* ── el agarre del canto derecho: 16 px de diana, la barrita solo bajo la mano (Lateral.swift:1219-1262) ── */
.sfl-agarre{position:absolute;right:0;top:0;bottom:0;width:16px;cursor:ew-resize;touch-action:none}
.sfl-agarre::after{content:"";position:absolute;left:50%;top:50%;width:3px;height:44px;margin:-22px 0 0 -1.5px;border-radius:1.5px;background:var(--sf-acento);opacity:0}
.sfl-agarre:hover::after,.sfl-agarre.sfl-arrastrando::after{opacity:1}

/* ── menu contextual ── */
.sfl-menu{position:absolute;pointer-events:auto;min-width:210px;padding:5px;border-radius:9px;background:var(--sf-barra-fondo);border:1px solid var(--sf-barra-borde);
  box-shadow:0 8px 28px rgba(0,0,0,.28);display:flex;flex-direction:column}
.sfl-menu button{appearance:none;display:block;width:100%;height:28px;margin:0;padding:0 10px;border:0;border-radius:6px;background:transparent;text-align:left;
  font:500 12.5px/28px var(--sf-fuente);color:var(--sf-texto);outline:none;cursor:default;white-space:nowrap}
.sfl-menu button:hover,.sfl-menu button:focus-visible{background:var(--sf-acento);color:#fff}
.sfl-menu button[data-peligro]{color:var(--sf-riesgo)}
.sfl-menu button[data-peligro]:hover,.sfl-menu button[data-peligro]:focus-visible{background:var(--sf-riesgo);color:#fff}

/* ── dialogos ── */
.sfl-velo{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.42)}
.sfl-dialogo{position:relative!important;width:min(440px,calc(100% - 32px));max-height:calc(100% - 48px);display:flex;flex-direction:column;padding:18px 18px 14px;border-radius:14px;
  background:var(--sf-barra-fondo);border:1px solid var(--sf-barra-borde);box-shadow:0 18px 50px rgba(0,0,0,.4)}
.sfl-dialogo h2{margin:0 0 8px;font:700 14px/1.3 var(--sf-fuente);color:var(--sfl-titulo)}
.sfl-dialogo p{margin:0 0 14px;font:500 12.5px/1.45 var(--sf-fuente);color:var(--sf-texto);white-space:pre-line;overflow:auto;overflow-wrap:anywhere}
.sfl-opciones{display:flex;flex-direction:column;gap:2px;margin:0 0 12px;overflow:auto;min-height:0}
.sfl-acciones{display:flex;flex-direction:column;gap:6px}
.sfl-acciones button,.sfl-opciones button{appearance:none;width:100%;height:32px;margin:0;padding:0 12px;border-radius:8px;border:1px solid var(--sf-bisel-borde);background:var(--sf-lienzo);
  font:600 12.5px/1 var(--sf-fuente);color:var(--sf-texto);text-align:center;outline:none;cursor:default}
.sfl-opciones button{text-align:left;border-color:transparent;background:transparent;font-weight:500}
.sfl-acciones button:hover,.sfl-opciones button:hover{background:var(--sf-hover)}
.sfl-acciones button:focus-visible,.sfl-opciones button:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfl-acciones button[data-peligro]{color:#fff;background:var(--sf-riesgo);border-color:var(--sf-riesgo)}
.sfl-acciones button[data-peligro]:hover{filter:brightness(1.08)}

/* ── aviso (cuando nadie mas muestra el mensaje) ── */
.sfl-aviso{position:absolute;left:14px;bottom:14px;max-width:min(420px,calc(100% - 28px));padding:8px 12px;border-radius:8px;pointer-events:none;
  background:var(--sf-globo-fondo);color:var(--sf-globo-letra);font:600 12px/1.35 var(--sf-fuente);box-shadow:0 2px 10px rgba(0,0,0,.3)}
.sfl-aviso[data-error]{box-shadow:0 0 0 1.5px var(--sf-riesgo),0 2px 10px rgba(0,0,0,.3)}
`;

let instalado = false;
export function instalarEstilos(): void {
  instalarCromo();
  if (instalado && document.getElementById("sfl-css")) return;
  const s = document.createElement("style");
  s.id = "sfl-css";
  s.textContent = CSS;
  document.head.appendChild(s);
  instalado = true;
}

export function aplicarTemaPanel(el: HTMLElement, tema: unknown): void {
  const t = temaDe(tema);
  aplicarVariables(el, t);
  el.style.setProperty("--sfl-titulo", t.tituloTexto);
  el.style.setProperty("--sfl-oro", t.oro);
  el.style.setProperty("--sfl-activa", t.nombre === "oscuro" ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.045)");
}
