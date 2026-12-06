
export const FUNDIDO_PROPIEDAD = "opacity";
export const FUNDIDO_CURVA = "ease-out";

export interface Vistazo {
  compacto: boolean;
  texto: Node;
}

const clave = (b: HTMLElement) => `${b.dataset.evento}|${b.dataset.diaIdx}`;

export function tomarVistazo(grid: ParentNode): Map<string, Vistazo> {
  const antes = new Map<string, Vistazo>();
  for (const b of grid.querySelectorAll<HTMLElement>(".rj-bloque[data-evento]")) {
    const texto = b.querySelector(".rj-texto");
    if (texto) antes.set(clave(b), { compacto: b.hasAttribute("data-compacto"), texto: texto.cloneNode(true) });
  }
  return antes;
}

export function fundirCambios(grid: ParentNode, antes: Map<string, Vistazo>, ms: number): number {
  let n = 0;
  for (const b of grid.querySelectorAll<HTMLElement>(".rj-bloque[data-evento]")) {
    const previo = antes.get(clave(b));
    const texto = b.querySelector<HTMLElement>(".rj-texto");
    if (!previo || !texto || previo.compacto === b.hasAttribute("data-compacto")) continue;
    const opciones = { duration: ms, easing: FUNDIDO_CURVA };
    texto.animate([{ [FUNDIDO_PROPIEDAD]: 0 }, { [FUNDIDO_PROPIEDAD]: 1 }], opciones);
    const saliente = b.ownerDocument.createElement("span");
    saliente.className = "rj-saliente";
    if (previo.compacto) saliente.setAttribute("data-compacto", "");
    saliente.append(previo.texto);
    b.append(saliente);
    const salida = saliente.animate([{ [FUNDIDO_PROPIEDAD]: 1 }, { [FUNDIDO_PROPIEDAD]: 0 }], opciones);
    salida.onfinish = () => saliente.remove();
    n++;
  }
  return n;
}
