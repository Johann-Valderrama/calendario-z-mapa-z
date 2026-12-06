import { ahora, type App } from "../app";
import type { TodoTask } from "../modelo";
import { aTextoFecha, aTextoHora, crearCampoFecha, crearCampoHora, crearMenu, type Menu } from "../selectores";
import type { EstadoTodoist } from "../todoist";
import { crearBotonCompletar } from "./completar";
import { DURACIONES, nombreProyectoDetalle, prioridadApi, prioridadUi } from "./cubos";
import { el } from "./dom";
import { iconoBandera, iconoCerrar, iconoEtiqueta, iconoTemporizador } from "./iconos";

export interface Detalle {
  el: HTMLElement;
  listo(): void;
  actualizar(t: TodoTask): void;
  quitar(): void;
}

const recortar = (s: string) => s.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");
const dos = (n: number) => String(n).padStart(2, "0");

export function crearDetalle(app: App, td: EstadoTodoist | null, inicial: TodoTask, alCerrar: () => void): Detalle {
  const f = app.fechas;
  let tarea = inicial;

  let contenido = tarea.content;
  let descripcion = tarea.description;
  let prioUi = prioridadUi(tarea.priority);
  let hasDate = false;
  let dia = "";
  let withTime = false;
  let hora = "";
  let duracion = tarea.durationMin ?? 30;
  const etiquetasElegidas = new Set<string>(tarea.labels);
  {
    const instante = ahora();
    const pd = f.componentes(instante);
    dia = `${pd.year}-${dos(pd.month)}-${dos(pd.day)}`;
    hora = `${dos(pd.hour)}:${dos(pd.minute)}`;
    if (tarea.due) {
      hasDate = true;
      const p = f.componentes(tarea.due);
      dia = `${p.year}-${dos(p.month)}-${dos(p.day)}`;
      withTime = tarea.hasTime;
      if (tarea.hasTime) hora = `${dos(p.hour)}:${dos(p.minute)}`;
    }
  }

  const raiz = el("aside", "sftp-detalle");
  raiz.dataset.testid = "tp-detalle";

  const cab = el("div", "sftp-d-cab");
  const proyecto = el("span", "sftp-d-proyecto");
  const cerrar = el("button", "sftp-d-cerrar");
  cerrar.type = "button";
  cerrar.setAttribute("aria-label", "Cerrar");
  cerrar.dataset.testid = "tp-cerrar";
  cerrar.append(iconoCerrar());
  cerrar.addEventListener("click", alCerrar);
  cab.append(proyecto, el("span", "sftp-d-espacio"), cerrar);

  const cuerpo = el("div", "sftp-d-cuerpo");
  const interior = el("div", "sftp-d-interior");
  cuerpo.append(interior);

  const filaTitulo = el("div", "sftp-d-titulo-fila");
  const completar = crearBotonCompletar(td, tarea, 14);
  completar.el.classList.add("sftp-d-completar");
  const titulo = el("textarea", "sftp-d-titulo");
  titulo.rows = 1;
  titulo.placeholder = "Tarea";
  titulo.value = contenido;
  titulo.dataset.testid = "tp-titulo";
  titulo.addEventListener("input", () => { contenido = titulo.value; ajustar(titulo, 20, 80, 0); });
  filaTitulo.append(completar.el, titulo);

  const desc = el("textarea", "sftp-d-desc");
  desc.rows = 2;
  desc.placeholder = "Descripción";
  desc.value = descripcion;
  desc.dataset.testid = "tp-descripcion";
  desc.addEventListener("input", () => { descripcion = desc.value; ajustar(desc, 32, 128, 22); });

  function ajustar(ta: HTMLTextAreaElement, minimo: number, maximo: number, extra: number): void {
    ta.style.height = "auto";
    const h = Math.max(minimo + extra, Math.min(maximo + extra, ta.scrollHeight + (extra > 0 ? 2 : 0)));
    ta.style.height = `${h}px`;
  }

  const campo = (nombre: string, ...hijos: HTMLElement[]): HTMLElement => {
    const c = el("div", "sftp-d-campo");
    c.append(el("div", "sftp-d-campo-titulo", nombre), ...hijos);
    return c;
  };

  const casilla = (texto: string, marcada: boolean, alCambiar: (v: boolean) => void, testid: string): HTMLElement => {
    const l = el("label", "sftp-d-casilla");
    const i = el("input", "");
    i.type = "checkbox";
    i.checked = marcada;
    i.dataset.testid = testid;
    i.addEventListener("change", () => alCambiar(i.checked));
    l.append(i, el("span", "sftp-d-casilla-texto", texto));
    return l;
  };

  const bloqueFecha = el("div", "sftp-d-fecha");
  const menus: Menu[] = [];
  const pintarFecha = () => {
    menus.splice(0).forEach((m) => m.cerrar());
    const hijos: HTMLElement[] = [casilla("con fecha", hasDate, (v) => { hasDate = v; pintarFecha(); }, "tp-con-fecha")];
    if (hasDate) {
      const fila1 = el("div", "sftp-d-fila");
      const dpick = crearCampoFecha({
        fechas: f, testid: "tp-dia", aria: "Fecha",
        leer: () => { const [y, m, d] = dia.split("-").map(Number); return f.fecha(y, m, d); },
        escribir: (n) => { dia = aTextoFecha(f, n); },
      });
      fila1.append(dpick.raiz, casilla("hora", withTime, (v) => { withTime = v; pintarFecha(); }, "tp-con-hora"));
      hijos.push(fila1);
      if (withTime) {
        const fila2 = el("div", "sftp-d-fila");
        const tpick = crearCampoHora({
          fechas: f, testid: "tp-hora", aria: "Hora",
          leer: () => { const [h, mi] = hora.split(":").map(Number); return f.fecha(2000, 1, 1, h, mi); },
          escribir: (n) => { hora = aTextoHora(f, n); },
        });
        const opciones: number[] = DURACIONES.includes(duracion as (typeof DURACIONES)[number]) ? [...DURACIONES] : [...DURACIONES, duracion];
        const menu = el("div", "sftp-d-dur");
        const textoDur = el("span", "sftp-d-dur-texto");
        const botonDur = crearMenu({
          testid: "tp-duracion-menu", claseBoton: "sftp-d-dur-etiqueta", etiquetaAria: "Duración", portal: app.region("superposiciones"),
          opciones: () => opciones.map((d) => ({ id: String(d), etiqueta: `${d} min` })),
          actual: () => String(duracion),
          alElegir: (id) => { duracion = Number(id); },
          pintarBoton: (b) => {
            textoDur.textContent = `${duracion}m`;
            b.replaceChildren(iconoTemporizador(), textoDur);
          },
        });
        menus.push(botonDur);
        menu.append(botonDur.boton);
        fila2.append(tpick.raiz, menu);
        hijos.push(fila2);
      }
    }
    bloqueFecha.replaceChildren(...hijos);
  };

  const bloquePrioridad = el("div", "sftp-d-prioridades");
  const pintarPrioridad = () => {
    bloquePrioridad.replaceChildren(...[1, 2, 3, 4].map((pr) => {
      const b = el("button", "sftp-d-prio");
      b.type = "button";
      b.dataset.testid = `tp-p${pr}`;
      if (prioUi === pr) b.dataset.on = "";
      const bandera = iconoBandera(pr !== 4);
      bandera.style.color = `var(--sf-prio-${prioridadApi(pr)})`;
      b.append(bandera, el("span", "sftp-d-prio-texto", `P${pr}`));
      b.addEventListener("click", () => { prioUi = pr; pintarPrioridad(); });
      return b;
    }));
  };

  const chips = el("div", "sftp-d-chips");
  const pintarEtiquetas = () => {
    const todas = [...new Set([...(td?.labels ?? []), ...etiquetasElegidas])].sort();
    const filas: HTMLElement[] = [];
    for (let i = 0; i < todas.length; i += 4) {
      const fila = el("div", "sftp-d-chips-fila");
      for (const l of todas.slice(i, i + 4)) {
        const b = el("button", "sftp-d-chip", `@${l}`);
        b.type = "button";
        b.dataset.testid = "tp-etiqueta";
        if (etiquetasElegidas.has(l)) b.dataset.on = "";
        b.addEventListener("click", () => {
          if (etiquetasElegidas.has(l)) etiquetasElegidas.delete(l);
          else etiquetasElegidas.add(l);
          pintarEtiquetas();
        });
        fila.append(b);
      }
      filas.push(fila);
    }
    chips.replaceChildren(...filas);
  };
  const nueva = el("input", "sftp-d-nueva");
  nueva.type = "text";
  nueva.placeholder = "nueva etiqueta + Enter";
  nueva.dataset.testid = "tp-nueva-etiqueta";
  nueva.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.isComposing) return;
    ev.preventDefault();
    ev.stopPropagation();
    const l = recortar(nueva.value);
    if (l !== "") etiquetasElegidas.add(l);
    nueva.value = "";
    pintarEtiquetas();
  });
  const filaNueva = el("div", "sftp-d-nueva-fila");
  filaNueva.append(iconoEtiqueta(), nueva);

  interior.append(
    filaTitulo,
    desc,
    campo("FECHA", bloqueFecha),
    campo("PRIORIDAD", bloquePrioridad),
    campo("ETIQUETAS", (() => { const c = el("div", "sftp-d-etiquetas"); c.append(chips, filaNueva); return c; })()),
  );

  const pie = el("div", "sftp-d-pie");
  const eliminar = el("button", "sftp-d-eliminar", "Eliminar");
  eliminar.type = "button";
  eliminar.dataset.testid = "tp-eliminar";
  const guardarBtn = el("button", "sftp-d-guardar", "Guardar");
  guardarBtn.type = "button";
  guardarBtn.dataset.testid = "tp-guardar";
  pie.append(eliminar, el("span", "sftp-d-espacio"), guardarBtn);

  raiz.append(cab, el("div", "sftp-d-linea"), cuerpo, el("div", "sftp-d-linea"), pie);

  eliminar.addEventListener("click", () => {
    void td?.deleteTask(tarea);
    alCerrar();
  });

  const guardar = () => {
    const limpio = recortar(contenido);
    let due: Date | undefined;
    if (hasDate) {
      const [y, m, d] = dia.split("-").map(Number);
      const inicio = f.fecha(y, m, d);
      const [h, mi] = hora.split(":").map(Number);
      due = withTime ? new Date(inicio.getTime() + (h * 60 + mi) * 60_000) : inicio;
    }
    void td?.updateTask(tarea, {
      content: limpio === "" ? tarea.content : limpio,
      priority: prioridadApi(prioUi),
      due,
      hasTime: hasDate && withTime,
      durationMin: hasDate && withTime ? duracion : undefined,
      description: descripcion,
      labels: [...etiquetasElegidas],
    });
    alCerrar();
  };
  guardarBtn.addEventListener("click", guardar);
  raiz.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.shiftKey || ev.isComposing) return;
    const t = ev.target as HTMLElement;
    if (t === desc || t === nueva || t.tagName === "BUTTON" || t.tagName === "SELECT") return;
    ev.preventDefault();
    guardar();
  });

  const pintarProyecto = () => { proyecto.textContent = nombreProyectoDetalle(td?.projects ?? [], tarea); };
  pintarProyecto();
  pintarFecha();
  pintarPrioridad();
  pintarEtiquetas();

  return {
    el: raiz,
    listo() {
      ajustar(titulo, 20, 80, 0);
      ajustar(desc, 32, 128, 22);
    },
    actualizar(t) {
      tarea = t;
      completar.poner(t);
      pintarProyecto();
      pintarEtiquetas();
    },
    quitar() {
      menus.forEach((m) => m.cerrar());
      raiz.remove();
    },
  };
}
