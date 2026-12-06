import { h } from "./dom";


export interface OpcionesDeslizador {
  minimo: number; maximo: number; paso: number; valor: number;
  etiqueta: string;
  alAbrir?: () => void;
  alMover: (v: number) => void;
  alCerrar?: () => void;
}

export function valorEn(x: number, ancho: number, minimo: number, maximo: number, paso: number): number {
  const riel = ancho - 14;
  const t = riel > 0 ? Math.max(0, Math.min(1, (x - 7) / riel)) : 0;
  const v = minimo + t * (maximo - minimo);
  return paso > 0 ? Math.round(v / paso) * paso : v;
}

export const fraccion = (v: number, minimo: number, maximo: number) =>
  maximo > minimo ? Math.max(0, Math.min(1, (v - minimo) / (maximo - minimo))) : 0;

export function crearDeslizador(o: OpcionesDeslizador): HTMLElement & { poner(v: number): void } {
  const lleno = h("div", { clase: "lleno" });
  const boton = h("div", { clase: "boton" });
  const riel = h("div", { clase: "riel" }, lleno);
  const n = h("div", {
    clase: "sf-desliz", role: "slider", tabindex: 0, "aria-label": o.etiqueta,
    "aria-valuemin": o.minimo, "aria-valuemax": o.maximo, "data-testid": `desliz-${o.etiqueta.toLowerCase()}`,
  }, riel, boton) as unknown as HTMLElement & { poner(v: number): void };
  let valor = o.valor;

  const pintar = () => {
    const t = fraccion(valor, o.minimo, o.maximo);
    lleno.style.width = `${t * 100}%`;
    boton.style.left = `calc(7px + (100% - 14px) * ${t})`;
    n.setAttribute("aria-valuenow", String(valor));
    n.setAttribute("aria-valuetext", String(o.paso < 1 ? valor.toFixed(1) : Math.round(valor)));
  };
  n.poner = (v) => { valor = v; pintar(); };
  pintar();

  const desde = (ev: PointerEvent) => valorEn(ev.clientX - n.getBoundingClientRect().left, n.clientWidth, o.minimo, o.maximo, o.paso);
  const mover = (v: number) => { valor = v; pintar(); o.alMover(v); };

  n.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    n.setPointerCapture(ev.pointerId);
    o.alAbrir?.();
    mover(desde(ev));
    const seguir = (e2: PointerEvent) => mover(desde(e2));
    const fin = () => {
      n.removeEventListener("pointermove", seguir);
      n.removeEventListener("pointerup", fin);
      n.removeEventListener("pointercancel", fin);
      o.alCerrar?.();
    };
    n.addEventListener("pointermove", seguir);
    n.addEventListener("pointerup", fin);
    n.addEventListener("pointercancel", fin);
  });

  n.addEventListener("keydown", (ev) => {
    const d = ev.key === "ArrowRight" || ev.key === "ArrowUp" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowDown" ? -1 : 0;
    if (!d) return;
    ev.preventDefault();
    ev.stopPropagation();
    const paso = o.paso > 0 ? o.paso : (o.maximo - o.minimo) / 100;
    o.alAbrir?.();
    mover(Math.max(o.minimo, Math.min(o.maximo, valor + d * paso)));
    o.alCerrar?.();
  });
  return n;
}
