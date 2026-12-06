type Atributos = Record<string, string | number | boolean | undefined | null>;
type Hijo = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Atributos = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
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

export class GloboRail {
  private nodo: HTMLElement | null = null;
  constructor(private raiz: HTMLElement) {}
  mostrar(boton: HTMLElement, texto: string, tecla?: string): void {
    this.quitar();
    const n = h("div", { clase: "sf-globo", role: "tooltip", "data-testid": "globo-rail" }, h("span", {}, texto));
    if (tecla) n.append(h("kbd", {}, tecla));
    this.raiz.append(n);
    const r = this.raiz.getBoundingClientRect(), b = boton.getBoundingClientRect();
    n.style.left = `${b.right - r.left + 10}px`;
    n.style.top = `${b.top - r.top + b.height / 2 - 13}px`;
    this.nodo = n;
  }
  quitar(): void { this.nodo?.remove(); this.nodo = null; }
}
