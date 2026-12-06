type Atributos = Record<string, string | number | boolean | undefined | null>;
type Hijo = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Atributos = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "clase") n.className = String(v);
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
