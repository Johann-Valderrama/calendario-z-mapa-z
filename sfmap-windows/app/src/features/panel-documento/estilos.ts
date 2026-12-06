import { instalarCromo } from "../barra-contextual";

export const ALTO_CABECERA = 54;
export const ALTO_BANDA = 52;

const CSS = `
.sfd-capa{position:fixed;top:0;right:0;bottom:0;width:var(--sfd-ancho,820px);z-index:46;pointer-events:none;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfd-capa,.sfd-capa *{box-sizing:border-box}
.sfd-capa[hidden]{display:none}
.sfd-banda{position:absolute;left:0;right:0;top:0;height:calc(${ALTO_BANDA}px*var(--sf-escala-ui,1));pointer-events:auto;
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);box-shadow:inset 0 1px 0 var(--sf-bisel-filo)}
.sfd-panel{position:absolute;left:0;right:0;top:calc(${ALTO_BANDA}px*var(--sf-escala-ui,1));bottom:0;pointer-events:auto;overflow:hidden;
  background:linear-gradient(to bottom,var(--sf-bisel-top) 0,var(--sf-bisel-mid) min(55%,90px),var(--sf-bisel-bot) 100%);
  box-shadow:inset 0 0 0 1px var(--sf-bisel-borde)}
.sfd-filo{position:absolute;left:0;top:0;bottom:0;width:1px;background:var(--sfd-reticula);pointer-events:none}
.sfd-linea{position:absolute;left:0;right:0;top:${ALTO_CABECERA - 1}px;height:1px;background:var(--sfd-reticula);pointer-events:none}
.sfd-titulo{position:absolute;left:16px;top:10px;height:18px;right:var(--sfd-controles,38px);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;
  font:700 14px/18px var(--sf-fuente);color:var(--sfd-titulo)}
.sfd-ruta{position:absolute;left:16px;top:30px;height:14px;right:38px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;direction:rtl;text-align:left;
  font:500 10px/14px var(--sf-mono);color:var(--sf-pie)}
.sfd-ruta>span{direction:ltr;unicode-bidi:embed}
.sfd-cerrar{position:absolute;right:10px;top:12px;width:20px;height:20px;min-width:var(--objetivo-min,20px);min-height:var(--objetivo-min,20px);margin:0;padding:0;border:0;
  background:transparent;display:flex;align-items:center;justify-content:center;cursor:default;outline:none;border-radius:6px}
.sfd-cerrar:hover{background:var(--sf-hover)}
.sfd-cerrar:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfd-recargar{position:absolute;right:38px;top:10px;width:69px;height:22px;min-height:var(--objetivo-min,22px);margin:0;padding:0;border:0;background:transparent;
  font:500 11px/22px var(--sf-fuente);color:var(--sf-pie);cursor:default;outline:none;border-radius:6px}
.sfd-recargar:hover{background:var(--sf-hover)}
.sfd-recargar:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfd-cuerpo{position:absolute;left:0;right:0;top:${ALTO_CABECERA}px;bottom:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;scrollbar-width:thin;
  scrollbar-color:var(--sf-bisel-borde) transparent;padding:14px 8px 14px 16px;user-select:text;-webkit-user-select:text}
.sfd-cuerpo::-webkit-scrollbar{width:8px}
.sfd-cuerpo::-webkit-scrollbar-thumb{background:var(--sf-bisel-borde);border-radius:4px}
.sfd-web{position:absolute;left:1px;right:0;top:${ALTO_CABECERA}px;bottom:0;overflow:hidden;background:rgb(14,14,14)}
.sfd-web iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#fff}
.sfd-agarre{position:absolute;left:0;top:0;bottom:0;width:14px;min-width:var(--objetivo-min,14px);cursor:ew-resize;touch-action:none}
.sfd-agarre::after{content:"";position:absolute;left:50%;top:50%;width:3px;height:44px;margin:-22px 0 0 -1.5px;border-radius:1.5px;background:var(--sf-acento);opacity:0}
.sfd-agarre:hover::after,.sfd-agarre[data-arrastrando="1"]::after{opacity:1}

.sfd-doc{position:relative;z-index:0;display:flex;flex-direction:column;isolation:isolate}
.sfd-doc *{box-sizing:border-box}
.sfd-p{position:relative;margin:0;overflow-wrap:anywhere}
.sfd-h1::after{content:"";position:absolute;left:-12px;bottom:-2px;width:42px;height:3px;background:var(--sf-acento)}
.sfd-cita::before{content:"";position:absolute;left:-10px;top:-2px;bottom:-2px;width:3px;background:var(--sfd-barra);opacity:.55}
.sfd-codigo{display:flex;flex-direction:column}
.sfd-codigo-linea{white-space:pre-wrap;overflow-wrap:break-word}
.sfd-codigo::before{content:"";position:absolute;left:-12px;right:0;top:-6px;bottom:-6px;border-radius:8px;background:var(--sfd-fondo);z-index:-1}
.sfd-ficha{position:relative;will-change:transform}
.sfd-ficha::before{content:"";position:absolute;left:-12px;right:0;top:-1px;bottom:-1px;background:var(--sfd-fondo);z-index:-1}
.sfd-regla{position:relative}
.sfd-regla::after{content:"";position:absolute;left:-12px;right:0;top:50%;height:1px;background:var(--sfd-reticula)}
.sfd-tabla{position:relative}
.sfd-fila{position:relative;white-space:nowrap;overflow:hidden}
.sfd-celda{position:absolute;top:0;white-space:nowrap}
.sfd-tabla-cabeza{overflow:visible}
.sfd-tabla-cabeza::before{content:"";position:absolute;left:-12px;right:0;top:-3px;bottom:-3px;background:var(--sfd-fondo);z-index:-1}
.sfd-tabla-cabeza::after{content:"";position:absolute;left:-12px;right:0;bottom:-3px;height:1px;background:var(--sfd-reticula)}
.sfd-vacio{font:500 12px/1.6 var(--sf-mono);color:var(--sf-pie);white-space:pre-wrap}
`;

export function instalarEstilos(): void {
  instalarCromo();
  if (document.getElementById("sfd-css")) return;
  const s = document.createElement("style");
  s.id = "sfd-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}
