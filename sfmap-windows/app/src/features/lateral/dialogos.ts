import { h } from "./dom";


export interface ItemMenu { id: string; texto: string; accion: () => void; peligro?: boolean }

export function abrirMenu(capa: HTMLElement, x: number, y: number, items: ItemMenu[], alCerrar?: () => void): () => void {
  const menu = h("div", { clase: "sfl-menu", role: "menu", "aria-label": "Acciones", "data-testid": "lateral-menu" });
  const botones: HTMLButtonElement[] = [];
  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    document.removeEventListener("pointerdown", fuera, true);
    window.removeEventListener("blur", cerrar);
    menu.remove();
    alCerrar?.();
  };
  const fuera = (ev: PointerEvent) => { if (!menu.contains(ev.target as Node)) cerrar(); };
  for (const it of items) {
    const b = h("button", { type: "button", role: "menuitem", "data-testid": `menu-${it.id}`, "data-peligro": it.peligro ? "1" : null }, it.texto);
    b.addEventListener("click", () => { cerrar(); it.accion(); });
    menu.append(b);
    botones.push(b);
  }
  menu.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === "Escape") { ev.preventDefault(); cerrar(); }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); botones[(i + 1) % botones.length].focus(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); botones[(i - 1 + botones.length) % botones.length].focus(); }
  });
  menu.addEventListener("contextmenu", (ev) => ev.preventDefault());
  capa.append(menu);
  const r = capa.getBoundingClientRect();
  const ancho = menu.offsetWidth, alto = menu.offsetHeight;
  menu.style.left = `${Math.max(4, Math.min(x - r.left, r.width - ancho - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y - r.top, r.height - alto - 4))}px`;
  document.addEventListener("pointerdown", fuera, true);
  window.addEventListener("blur", cerrar);
  botones[0]?.focus();
  return cerrar;
}

export interface BotonDialogo { texto: string; valor: string; peligro?: boolean }

export interface OpcionesConfirmar {
  titulo: string;
  cuerpo?: string;
  botones: BotonDialogo[];
  alCancelar?: string;
  foco?: string;
  testid?: string;
}

function velo(capa: HTMLElement, titulo: string, testid: string, contenido: (cerrar: (v: string | null) => void) => HTMLElement[]): Promise<string | null> {
  return new Promise((resolver) => {
    const antes = document.activeElement as HTMLElement | null;
    const tarjeta = h("div", { clase: "sf-tarjeta sfl-dialogo", role: "dialog", "aria-modal": "true", "aria-label": titulo, "data-testid": testid });
    const fondo = h("div", { clase: "sfl-velo", "data-testid": `${testid}-velo` }, tarjeta);
    let hecho = false;
    const cerrar = (v: string | null) => {
      if (hecho) return;
      hecho = true;
      fondo.remove();
      (antes && document.contains(antes) ? antes : null)?.focus?.({ preventScroll: true });
      resolver(v);
    };
    tarjeta.append(...contenido(cerrar));
    fondo.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") { ev.preventDefault(); cerrar(null); }
      if (ev.key === "Tab") {
        const f = [...tarjeta.querySelectorAll<HTMLElement>("button")];
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        ev.preventDefault();
        f[(i + (ev.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });
    fondo.addEventListener("pointerdown", (ev) => { if (ev.target === fondo) cerrar(null); });
    fondo.addEventListener("contextmenu", (ev) => ev.preventDefault());
    capa.append(fondo);
  });
}

export function confirmar(capa: HTMLElement, o: OpcionesConfirmar): Promise<string | null> {
  const testid = o.testid ?? "dialogo";
  return velo(capa, o.titulo, testid, (cerrar) => {
    const acciones = h("div", { clase: "sfl-acciones" });
    let foco: HTMLButtonElement | null = null;
    o.botones.forEach((b, i) => {
      const n = h("button", { type: "button", "data-testid": `${testid}-${b.valor}`, "data-peligro": b.peligro ? "1" : null }, b.texto);
      n.addEventListener("click", () => cerrar(b.valor));
      acciones.append(n);
      if (b.valor === o.foco || (!o.foco && i === o.botones.length - 1)) foco = n;
    });
    queueMicrotask(() => foco?.focus());
    return [h("h2", {}, o.titulo), o.cuerpo ? h("p", {}, o.cuerpo) : null, acciones].filter(Boolean) as HTMLElement[];
  }).then((v) => v ?? o.alCancelar ?? null);
}

export interface OpcionElegir { texto: string; valor: string }

export function elegir(capa: HTMLElement, o: { titulo: string; cuerpo?: string; opciones: OpcionElegir[]; testid?: string }): Promise<string | null> {
  const testid = o.testid ?? "dialogo-elegir";
  return velo(capa, o.titulo, testid, (cerrar) => {
    const lista = h("div", { clase: "sfl-opciones", role: "listbox", "aria-label": o.titulo });
    for (const op of o.opciones) {
      const b = h("button", { type: "button", role: "option", "data-testid": `${testid}-opcion`, "data-valor": op.valor }, op.texto);
      b.addEventListener("click", () => cerrar(op.valor));
      lista.append(b);
    }
    const cancelar = h("button", { type: "button", "data-testid": `${testid}-cancelar` }, "Cancelar");
    cancelar.addEventListener("click", () => cerrar(null));
    queueMicrotask(() => (lista.querySelector("button") as HTMLElement | null ?? cancelar).focus());
    return [h("h2", {}, o.titulo), o.cuerpo ? h("p", {}, o.cuerpo) : null, lista, h("div", { clase: "sfl-acciones" }, cancelar)].filter(Boolean) as HTMLElement[];
  });
}

export function mostrarAviso(capa: HTMLElement, texto: string, error = false): void {
  capa.querySelector("[data-testid=lateral-aviso]")?.remove();
  const n = h("div", { clase: "sfl-aviso", role: error ? "alert" : "status", "data-testid": "lateral-aviso", "data-error": error ? "1" : null }, texto);
  capa.append(n);
  setTimeout(() => n.remove(), 4000);
}
