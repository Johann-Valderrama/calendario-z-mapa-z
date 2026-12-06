import type { EstadoTexto } from "./historial";

export interface Campo {
  readonly nodo: HTMLElement;
  leer(): EstadoTexto;
  poner(s: EstadoTexto): void;
  insertar(texto: string): void;
  normalizar(): void;
}

export function campoTextarea(t: HTMLTextAreaElement): Campo {
  return {
    nodo: t,
    leer: () => ({ valor: t.value, ini: t.selectionStart, fin: t.selectionEnd }),
    poner(s) { t.value = s.valor; t.setSelectionRange(s.ini, s.fin); },
    insertar(texto) {
      if (document.execCommand("insertText", false, texto)) return;
      t.setRangeText(texto, t.selectionStart, t.selectionEnd, "end");
      t.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: texto, bubbles: true }));
    },
    normalizar() { },
  };
}


const esBloque = (n: Node) => n instanceof HTMLElement && /^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(n.tagName);
const MARCA = "";

export function textoPlano(raiz: Node): string {
  const lineas: string[] = [""];
  let empezada = false;
  const nueva = () => { lineas.push(""); empezada = false; };
  const visitar = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) { lineas[lineas.length - 1] += (n as Text).data; empezada = true; return; }
    if (n instanceof HTMLBRElement) {
      const padre = n.parentNode;
      const relleno = n.nextSibling === null && padre !== null && (padre === raiz || esBloque(padre));
      if (relleno) { empezada = true; return; }
      nueva();
      return;
    }
    const bloque = esBloque(n);
    if (bloque && empezada) nueva();
    n.childNodes.forEach(visitar);
    if (bloque && empezada) nueva();
  };
  raiz.childNodes.forEach(visitar);
  if (!empezada && lineas.length > 1) lineas.pop();
  return lineas.join("\n");
}

export interface Vestido { fuente(linea: number): Partial<CSSStyleDeclaration> }

export function campoEditable(d: HTMLDivElement, vestido: Vestido): Campo {
  const lineas = () => Array.from(d.children) as HTMLElement[];
  const offsetDe = (nodo: Node, off: number): number => {
    const ls = lineas();
    if (nodo === d) return ls.slice(0, off).reduce((a, l) => a + (l.textContent ?? "").length + 1, 0);
    let i = ls.findIndex((l) => l.contains(nodo));
    if (i < 0) i = ls.length - 1;
    const antes = ls.slice(0, i).reduce((a, l) => a + (l.textContent ?? "").length + 1, 0);
    const dentro = nodo.nodeType === Node.TEXT_NODE ? off : off > 0 ? (ls[i].textContent ?? "").length : 0;
    return antes + dentro;
  };
  const leer = (): EstadoTexto => {
    const valor = lineas().map((l) => l.textContent ?? "").join("\n");
    const sel = document.getSelection();
    if (!sel || sel.rangeCount === 0 || !d.contains(sel.anchorNode) || !d.contains(sel.focusNode)) return { valor, ini: valor.length, fin: valor.length };
    const a = offsetDe(sel.anchorNode as Node, sel.anchorOffset), b = offsetDe(sel.focusNode as Node, sel.focusOffset);
    return { valor, ini: Math.min(a, b), fin: Math.max(a, b) };
  };
  const leerTocado = (): EstadoTexto => {
    const sel = document.getSelection();
    if (sel && sel.rangeCount > 0 && d.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      const fin = r.cloneRange(); fin.collapse(false);
      fin.insertNode(document.createTextNode(MARCA));
      if (!r.collapsed) { const ini = r.cloneRange(); ini.collapse(true); ini.insertNode(document.createTextNode(MARCA)); }
    }
    const crudo = textoPlano(d);
    const a = crudo.indexOf(MARCA), b = crudo.lastIndexOf(MARCA);
    const valor = crudo.split(MARCA).join("");
    if (a < 0) return { valor, ini: valor.length, fin: valor.length };
    return { valor, ini: a, fin: a === b ? a : b - 1 };
  };
  const lugar = (off: number): [Node, number] => {
    let resto = off;
    const ls = lineas();
    for (let i = 0; i < ls.length; i++) {
      const t = ls[i].firstChild;
      const largo = t instanceof Text ? t.data.length : 0;
      if (resto <= largo || i === ls.length - 1) return t instanceof Text ? [t, Math.min(resto, largo)] : [ls[i], 0];
      resto -= largo + 1;
    }
    return [d, 0];
  };
  const poner = (s: EstadoTexto) => {
    d.replaceChildren(...s.valor.split("\n").map((l, i) => {
      const div = document.createElement("div");
      Object.assign(div.style, vestido.fuente(i));
      div.appendChild(l === "" ? document.createElement("br") : document.createTextNode(l));
      return div;
    }));
    if (document.activeElement !== d) return;
    const [na, oa] = lugar(s.ini), [nb, ob] = lugar(s.fin);
    document.getSelection()?.setBaseAndExtent(na, oa, nb, ob);
  };
  return {
    nodo: d,
    leer,
    poner,
    insertar(texto) {
      if (texto === "\n") { document.execCommand("insertParagraph"); return; }
      document.execCommand("insertText", false, texto);
    },
    normalizar() { poner(leerTocado()); },
  };
}
