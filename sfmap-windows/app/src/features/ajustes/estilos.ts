import { instalarCromo } from "../barra-contextual";

const CSS = `
.sfa-capa{position:absolute;inset:0;pointer-events:none;z-index:43;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased}
.sfa-capa,.sfa-capa *,.sfa-hoja,.sfa-hoja *{box-sizing:border-box}
.sfa-capa [hidden],.sfa-hoja[hidden]{display:none!important}
.sfa-engrane{position:absolute;right:14px;top:11px;width:30px;height:30px;min-width:30px;border-radius:8px;pointer-events:auto}
.sfa-pop{position:absolute;right:14px;top:46px;width:360px;max-height:calc(100% - 60px);overflow:auto;padding:18px 18px 14px;border-radius:16px;
  display:flex;flex-direction:column;gap:5px;pointer-events:auto;user-select:none;-webkit-user-select:none}
.sfa-titulo{font:750 20px/26px var(--sf-fuente);color:var(--sfa-titulo)}
.sfa-sub{font:500 11px/16px var(--sf-fuente);color:var(--sf-pie);margin-bottom:6px}
.sfa-seccion{font:650 11px/16px var(--sf-fuente);color:var(--sfa-titulo);margin:8px 0 2px;letter-spacing:.3px}
.sfa-accion{appearance:none;display:block;width:100%;height:30px;padding:0 12px;margin:0;border-radius:8px;border:1px solid var(--sf-trazo);
  background:var(--sf-card-relleno);color:var(--sf-texto);font:600 12px/1 var(--sf-fuente);text-align:left;outline:none;cursor:default}
.sfa-accion:hover:not(:disabled){background:var(--sf-hover)}
.sfa-accion:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfa-accion:disabled{opacity:.4}
.sfa-casilla{display:flex;align-items:center;gap:9px;height:25px;font:550 12px/1 var(--sf-fuente);color:var(--sf-texto);cursor:default}
.sfa-casilla input{width:15px;height:15px;margin:0;accent-color:var(--sf-acento)}
.sfa-fila{display:flex;align-items:center;gap:10px;min-height:30px}
.sfa-fila>span{flex:none;width:52px;font:550 12px/1 var(--sf-fuente);color:var(--sf-texto)}
.sfa-seg{flex:1;display:flex;gap:4px}
.sfa-seg button{appearance:none;flex:1 1 auto;height:26px;padding:0 8px;margin:0;border-radius:7px;border:1px solid var(--sf-trazo);background:var(--sf-lienzo);
  color:var(--sf-texto);font:600 11px/1 var(--sf-fuente);outline:none;cursor:default;white-space:nowrap}
.sfa-seg button:hover{background:var(--sf-hover)}
.sfa-seg button[aria-checked="true"]{border-color:var(--sf-acento);color:var(--sf-acento);box-shadow:inset 0 0 0 1px var(--sf-acento)}
.sfa-seg button:focus-visible{box-shadow:0 0 0 2px var(--sf-acento)}
.sfa-pie{margin-top:8px;font:500 10px/14px var(--sf-fuente);color:var(--sf-pie)}

.sfa-hoja{position:absolute;inset:0;z-index:80;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:20px;
  background:rgba(0,0,0,.42);pointer-events:auto;font-family:var(--sf-fuente);color:var(--sf-texto);-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none}
.sfa-hoja-tarjeta{position:relative;margin:auto;max-width:100%;padding:24px 30px 14px;border-radius:18px}
.sfa-hoja-cab{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
.sfa-hoja-titulo{font:800 17px/24px var(--sf-fuente);color:var(--sfa-titulo)}
.sfa-hoja-nota{margin:4px 0 10px;font:500 11.5px/18px var(--sf-fuente);color:var(--sf-texto)}
.sfa-hoja-cuerpo{display:flex;gap:30px;align-items:flex-start;flex-wrap:wrap}
.sfa-hoja-col{width:400px;max-width:100%}
.sfa-grupo{margin-bottom:14px}
.sfa-grupo h3{margin:0 0 8px;font:800 10.5px/16px var(--sf-fuente);letter-spacing:.4px;text-transform:uppercase;color:var(--sf-pie)}
.sfa-fila-atajo{display:grid;grid-template-columns:170px 1fr;gap:0 12px;min-height:22px;align-items:start}
.sfa-fila-atajo b{font:700 11.5px/18px var(--sf-fuente);color:var(--sfa-titulo);text-align:right}
.sfa-fila-atajo span{font:500 11.5px/18px var(--sf-fuente);color:var(--sf-texto)}
.sfa-propia{margin-left:8px;padding:0 6px;border-radius:8px;font:600 9.5px/14px var(--sf-fuente);font-style:normal;color:var(--sfa-titulo);background:var(--sf-acento-suave,rgba(128,128,128,.16));white-space:nowrap}
`;

export function instalarEstilos(): void {
  instalarCromo();
  if (document.getElementById("sfa-css")) return;
  const s = document.createElement("style");
  s.id = "sfa-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
};
