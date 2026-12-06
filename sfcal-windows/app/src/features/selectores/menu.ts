export interface OpcionMenu {
  id: string;
  etiqueta: string;
  icono?: () => SVGElement;
  separador?: boolean;
}

export interface OpcionesMenu {
  testid: string;
  claseBoton: string;
  etiquetaAria: string;
  portal: HTMLElement;
  opciones(): OpcionMenu[];
  actual(): string;
  alElegir(id: string): void;
  pintarBoton(boton: HTMLButtonElement): void;
}

export interface Menu {
  boton: HTMLButtonElement;
  refrescar(): void;
  cerrar(): void;
}

export function crearMenu(o: OpcionesMenu): Menu {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = `sel-menu ${o.claseBoton}`;
  boton.dataset.testid = o.testid;
  boton.setAttribute("aria-haspopup", "listbox");
  boton.setAttribute("aria-expanded", "false");
  boton.setAttribute("aria-label", o.etiquetaAria);
  let lista: HTMLElement | null = null;
  let resaltada = 0;
  let quitarGlobales: (() => void) | null = null;

  const refrescar = () => o.pintarBoton(boton);

  const marcar = () => {
    lista?.querySelectorAll<HTMLElement>("[role=option]").forEach((el, i) => {
      el.dataset.resaltada = String(i === resaltada);
      el.setAttribute("aria-selected", String(el.dataset.valor === o.actual()));
    });
  };

  const cerrar = () => {
    if (!lista) return;
    quitarGlobales?.();
    quitarGlobales = null;
    lista.remove();
    lista = null;
    boton.setAttribute("aria-expanded", "false");
  };

  const elegir = (id: string) => {
    cerrar();
    boton.focus();
    o.alElegir(id);
    refrescar();
  };

  const abrir = () => {
    if (lista) return;
    const opciones = o.opciones();
    const el = document.createElement("div");
    el.className = "sel-lista";
    el.dataset.selMenu = o.testid;
    el.dataset.testid = `${o.testid}-lista`;
    el.setAttribute("role", "listbox");
    for (const op of opciones) {
      const fila = document.createElement("div");
      fila.className = "sel-opcion";
      fila.setAttribute("role", "option");
      fila.dataset.testid = `${o.testid}-opcion`;
      fila.dataset.valor = op.id;
      if (op.icono) {
        const ic = document.createElement("span");
        ic.className = "sel-opcion-icono";
        ic.append(op.icono());
        fila.append(ic);
      }
      const texto = document.createElement("span");
      texto.textContent = op.etiqueta;
      fila.append(texto);
      fila.addEventListener("click", () => elegir(op.id));
      el.append(fila);
      if (op.separador) {
        const sep = document.createElement("div");
        sep.className = "sel-opcion-separador";
        sep.setAttribute("role", "separator");
        el.append(sep);
      }
    }
    o.portal.append(el);
    lista = el;
    resaltada = Math.max(0, opciones.findIndex((op) => op.id === o.actual()));
    marcar();
    const capa = o.portal.getBoundingClientRect();
    const b = boton.getBoundingClientRect();
    el.style.minWidth = `${Math.round(b.width)}px`;
    const alto = el.offsetHeight;
    const cabeAbajo = b.bottom + 3 + alto + 8 <= capa.bottom;
    el.style.left = `${Math.round(b.left - capa.left)}px`;
    el.style.top = `${Math.round((cabeAbajo ? b.bottom + 3 : b.top - 3 - alto) - capa.top)}px`;
    boton.setAttribute("aria-expanded", "true");
    const fuera = (ev: PointerEvent) => {
      const t = ev.target as Node | null;
      if (t && (el.contains(t) || boton.contains(t))) return;
      cerrar();
    };
    const tecla = (ev: KeyboardEvent) => {
      const parar = () => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      if (ev.key === "Escape") {
        parar();
        cerrar();
        boton.focus();
      } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        parar();
        resaltada = (resaltada + (ev.key === "ArrowDown" ? 1 : -1) + opciones.length) % opciones.length;
        marcar();
      } else if (ev.key === "Enter" || ev.key === " ") {
        parar();
        elegir(opciones[resaltada].id);
      } else if (ev.key === "Tab") cerrar();
    };
    const sobre = (ev: PointerEvent) => {
      const i = [...el.querySelectorAll("[role=option]")].indexOf((ev.target as Element).closest(".sel-opcion") as Element);
      if (i >= 0 && i !== resaltada) {
        resaltada = i;
        marcar();
      }
    };
    document.addEventListener("pointerdown", fuera, true);
    document.addEventListener("keydown", tecla, true);
    el.addEventListener("pointermove", sobre);
    quitarGlobales = () => {
      document.removeEventListener("pointerdown", fuera, true);
      document.removeEventListener("keydown", tecla, true);
    };
  };

  boton.addEventListener("click", () => (lista ? cerrar() : abrir()));
  boton.addEventListener("keydown", (ev) => {
    if (!lista && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
      ev.preventDefault();
      abrir();
    }
  });
  refrescar();
  return { boton, refrescar, cerrar };
}
