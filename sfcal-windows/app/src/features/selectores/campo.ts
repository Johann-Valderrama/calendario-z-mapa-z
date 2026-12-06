import type { DateKit } from "../fechas";
import {
  aTextoFecha, aTextoHora, conSegmentoFecha, conSegmentoHora, disposicionFecha, pasoFecha, pasoHora, SEGMENTOS_HORA, teclearDigito,
  textoSegmentoFecha, textoSegmentoHora, type SegmentoFecha, type SegmentoHora,
} from "./logica";

export interface OpcionesCampo {
  fechas: DateKit;
  testid: string;
  aria: string;
  leer(): Date;
  escribir(n: Date): void;
  alCambiar?(): void;
  escalonador?: boolean;
}

export interface OpcionesCampoFecha extends OpcionesCampo {
  minimo?(): Date;
}

export interface CampoSelector {
  raiz: HTMLElement;
  refrescar(): void;
  paso(delta: 1 | -1): void;
}

const ROTULOS: Record<SegmentoFecha | SegmentoHora, string> = { dia: "día", mes: "mes", anio: "año", hora: "hora", minuto: "minutos" };

type Seg = SegmentoFecha | SegmentoHora;

interface Modelo<S extends Seg> {
  segmentos: readonly S[];
  separadores: readonly string[];
  texto(s: S): string;
  paso(s: S, delta: number): Date;
  fijar(s: S, valor: number): Date;
}

function montar<S extends Seg>(o: OpcionesCampo, claseTipo: string, m: Modelo<S>, extra: () => Record<string, string>): CampoSelector {
  const raiz = document.createElement("div");
  raiz.className = `sel-campo ${claseTipo}`;
  raiz.dataset.testid = o.testid;
  raiz.setAttribute("role", "group");
  raiz.setAttribute("aria-label", o.aria);

  const texto = document.createElement("div");
  texto.className = "sel-campo-texto";
  const celdas = new Map<S, HTMLElement>();
  let activo: S = m.segmentos[0];
  let acumulado = "";

  const aplicar = (nueva: Date) => {
    o.escribir(nueva);
    o.alCambiar?.();
    refrescar();
  };

  const enfocar = (s: S) => {
    activo = s;
    celdas.get(s)?.focus();
  };

  m.segmentos.forEach((s, i) => {
    const celda = document.createElement("span");
    celda.className = "sel-seg";
    celda.dataset.seg = s;
    celda.setAttribute("role", "spinbutton");
    celda.setAttribute("aria-label", `${o.aria}, ${ROTULOS[s]}`);
    celda.tabIndex = 0;
    celda.addEventListener("focus", () => {
      activo = s;
      acumulado = "";
    });
    celda.addEventListener("pointerdown", () => {
      activo = s;
      acumulado = "";
    });
    celda.addEventListener("keydown", (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (/^\d$/.test(ev.key) || ev.key.startsWith("Arrow") || ev.key === "Backspace" || ev.key === "Delete") ev.stopPropagation();
      if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
        ev.preventDefault();
        acumulado = "";
        aplicar(m.paso(s, ev.key === "ArrowUp" ? 1 : -1));
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        const j = i + (ev.key === "ArrowRight" ? 1 : -1);
        if (j >= 0 && j < m.segmentos.length) enfocar(m.segmentos[j]);
      } else if (/^\d$/.test(ev.key)) {
        ev.preventDefault();
        const r = teclearDigito(s, acumulado, ev.key);
        acumulado = r.texto;
        if (r.valor !== null) aplicar(m.fijar(s, r.valor));
      } else if (ev.key === "Backspace" || ev.key === "Delete") {
        ev.preventDefault();
        acumulado = "";
      }
    });
    celdas.set(s, celda);
    texto.append(celda);
    if (i < m.separadores.length) {
      const sep = document.createElement("span");
      sep.className = "sel-sep";
      sep.textContent = m.separadores[i];
      sep.setAttribute("aria-hidden", "true");
      texto.append(sep);
    }
  });

  raiz.append(texto);
  if (o.escalonador !== false) raiz.append(crearEscalonador(o.testid, o.aria, (d) => aplicar(m.paso(activo, d))));

  function refrescar(): void {
    for (const [s, c] of celdas) c.textContent = m.texto(s);
    const v = extra();
    Object.assign(raiz.dataset, v);
  }

  refrescar();
  return { raiz, refrescar, paso: (d) => aplicar(m.paso(activo, d)) };
}

function crearEscalonador(testid: string, aria: string, alPulsar: (delta: 1 | -1) => void): HTMLElement {
  const escalonador = document.createElement("div");
  escalonador.className = "sel-escalonador";
  const flecha = (sentido: 1 | -1) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `sel-esc sel-esc-${sentido === 1 ? "arriba" : "abajo"}`;
    b.tabIndex = -1;
    b.dataset.testid = `${testid}-${sentido === 1 ? "mas" : "menos"}`;
    b.setAttribute("aria-label", `${sentido === 1 ? "Aumentar" : "Disminuir"} ${aria}`);
    b.addEventListener("pointerdown", (ev) => ev.preventDefault());
    b.addEventListener("click", () => alPulsar(sentido));
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "7");
    svg.setAttribute("height", "4");
    svg.setAttribute("viewBox", "0 0 7 4");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", sentido === 1 ? "M0.8 3.2 L3.5 0.8 L6.2 3.2" : "M0.8 0.8 L3.5 3.2 L6.2 0.8");
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.append(p);
    b.append(svg);
    return b;
  };
  escalonador.append(flecha(1), flecha(-1));
  return escalonador;
}

export function unirFechaHora(testid: string, aria: string, fecha: CampoSelector, hora: CampoSelector): CampoSelector {
  const raiz = document.createElement("div");
  raiz.className = "sel-campo sel-campo-fechahora";
  raiz.dataset.testid = testid;
  raiz.setAttribute("role", "group");
  raiz.setAttribute("aria-label", aria);
  const coma = document.createElement("span");
  coma.className = "sel-sep";
  coma.textContent = ", ";
  coma.setAttribute("aria-hidden", "true");
  let ultimo: CampoSelector = fecha;
  fecha.raiz.addEventListener("focusin", () => (ultimo = fecha));
  hora.raiz.addEventListener("focusin", () => (ultimo = hora));
  const paso = (d: 1 | -1) => ultimo.paso(d);
  const texto = document.createElement("div");
  texto.className = "sel-campo-texto";
  texto.append(fecha.raiz, coma, hora.raiz);
  raiz.append(texto, crearEscalonador(testid, aria, paso));
  return { raiz, refrescar: () => { fecha.refrescar(); hora.refrescar(); }, paso };
}

export function crearCampoFecha(o: OpcionesCampoFecha): CampoSelector {
  const { fechas } = o;
  const { segmentos, separadores } = disposicionFecha();
  const campo = montar<SegmentoFecha>(
    o, "sel-campo-fecha",
    {
      segmentos,
      separadores,
      texto: (s) => textoSegmentoFecha(fechas, o.leer(), s),
      paso: (s, d) => pasoFecha(fechas, o.leer(), s, d),
      fijar: (s, v) => conSegmentoFecha(fechas, o.leer(), s, v),
    },
    () => ({ valor: aTextoFecha(fechas, o.leer()), minimo: o.minimo ? aTextoFecha(fechas, o.minimo()) : "" }),
  );
  Object.defineProperty(campo.raiz, "value", { get: () => aTextoFecha(fechas, o.leer()) });
  Object.defineProperty(campo.raiz, "min", { get: () => (o.minimo ? aTextoFecha(fechas, o.minimo()) : "") });
  return campo;
}

export function crearCampoHora(o: OpcionesCampo): CampoSelector {
  const { fechas } = o;
  const campo = montar<SegmentoHora>(
    o, "sel-campo-hora",
    {
      segmentos: SEGMENTOS_HORA,
      separadores: [":"],
      texto: (s) => textoSegmentoHora(fechas, o.leer(), s),
      paso: (s, d) => pasoHora(fechas, o.leer(), s, d),
      fijar: (s, v) => conSegmentoHora(fechas, o.leer(), s, v),
    },
    () => ({ valor: aTextoHora(fechas, o.leer()) }),
  );
  Object.defineProperty(campo.raiz, "value", { get: () => aTextoHora(fechas, o.leer()) });
  return campo;
}
