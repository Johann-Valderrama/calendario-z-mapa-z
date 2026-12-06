
type Atributos = Record<string, string | number | boolean | undefined | null>;
type Hijo = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Atributos = {}, ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "clase") n.className = String(v);
    else if (k === "estilo") n.setAttribute("style", String(v));
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of hijos) if (c) n.append(c);
  return n;
}

export function svgNodo(marcado: string): Element {
  const t = document.createElement("template");
  t.innerHTML = marcado.trim();
  return t.content.firstElementChild as Element;
}

export function enPanel(n: HTMLElement, panelAlto: number, x: number, yAbajo: number, w: number, hgt: number): HTMLElement {
  Object.assign(n.style, { position: "absolute", left: `${x}px`, top: `${panelAlto - (yAbajo + hgt)}px`, width: `${w}px`, height: `${hgt}px` });
  return n;
}

export function en(n: HTMLElement, x: number, y: number, w?: number, hgt?: number): HTMLElement {
  Object.assign(n.style, { position: "absolute", left: `${x}px`, top: `${y}px` });
  if (w !== undefined) n.style.width = `${w}px`;
  if (hgt !== undefined) n.style.height = `${hgt}px`;
  return n;
}
