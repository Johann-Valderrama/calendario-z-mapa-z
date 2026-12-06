import { ALCANCES, GROSORES_GOMA, ajustesGoma, alCambiarGoma, ponerGoma } from "../goma";
import { h } from "./dom";

export function crearPanelGoma(): { nodo: HTMLElement; destruir(): void } {
  const nodo = h("div", { clase: "sfr-panel sfr-goma", "data-testid": "panel-goma" });
  const tams = h("div", { clase: "sfr-fila" });
  const alcs = h("div", { clase: "sfr-fila" });
  nodo.append(h("div", { clase: "sfr-rot" }, "TAMAÑO"), tams, h("div", { clase: "sfr-rot" }, "ALCANCE"), alcs);

  const botonesTam = GROSORES_GOMA.map((g) => {
    const d = Math.round(6 + (g / 80) * 20);
    const b = h("button", { type: "button", clase: "sfr-casilla", "data-testid": `goma-tam-${g}`, "aria-label": `Tamaño ${g}`, title: `${g}` },
      h("span", { clase: "sfr-disco", estilo: `width:${d}px;height:${d}px` }));
    b.addEventListener("click", () => ponerGoma({ grosor: g }));
    tams.append(b);
    return [g, b] as const;
  });
  const botonesAlc = ALCANCES.map((a) => {
    const b = h("button", { type: "button", clase: "sfr-opcion", "data-testid": `goma-alcance-${a.id}`, "aria-label": `Alcance ${a.nombre}: ${a.ayuda}`, title: a.ayuda }, a.nombre);
    b.addEventListener("click", () => ponerGoma({ alcance: a.id }));
    alcs.append(b);
    return [a.id, b] as const;
  });
  const pintar = () => {
    const a = ajustesGoma();
    for (const [g, b] of botonesTam) b.setAttribute("aria-pressed", String(g === a.grosor));
    for (const [id, b] of botonesAlc) b.setAttribute("aria-pressed", String(id === a.alcance));
  };
  pintar();
  const quitar = alCambiarGoma(pintar);
  return { nodo, destruir: quitar };
}
