import { teclasPara } from "../plataforma";
import { h } from "./dom";

export class Globo {
  private nodo: HTMLElement | null = null;

  constructor(private raiz: HTMLElement) {}

  mostrar(boton: HTMLElement, texto: string, tecla?: string): void {
    this.quitar();
    const n = h("div", { clase: "sf-globo", role: "tooltip", "data-testid": "globo" }, h("span", {}, texto));
    if (tecla) n.append(h("kbd", {}, teclasPara(tecla)));
    this.raiz.append(n);
    const r = this.raiz.getBoundingClientRect();
    const b = boton.getBoundingClientRect();
    const w = n.offsetWidth;
    let x = b.right - r.left + 10;
    if (x + w > r.width - 4) x = Math.max(4, b.left - r.left - 10 - w);
    n.style.left = `${x}px`;
    n.style.top = `${b.top - r.top + b.height / 2 - 13}px`;
    this.nodo = n;
  }

  quitar(): void {
    this.nodo?.remove();
    this.nodo = null;
  }

  get visible(): boolean { return this.nodo !== null; }
}
