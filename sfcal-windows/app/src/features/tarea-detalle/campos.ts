export function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase = "", texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function boton(clase: string, testid: string, texto: string): HTMLButtonElement {
  const b = el("button", clase, texto);
  b.type = "button";
  b.dataset.testid = testid;
  return b;
}

export function casilla(clase: string, testid: string, texto: string, valor: boolean, alCambiar: (v: boolean) => void): { raiz: HTMLLabelElement; input: HTMLInputElement } {
  const raiz = el("label", clase);
  const input = el("input");
  input.type = "checkbox";
  input.checked = valor;
  input.dataset.testid = testid;
  input.addEventListener("change", () => alCambiar(input.checked));
  raiz.append(input, el("span", "", texto));
  return { raiz, input };
}
