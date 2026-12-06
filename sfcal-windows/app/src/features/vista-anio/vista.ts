import { ahora, type App } from "../app";
import { cap } from "../fechas";
import { tareasConFecha } from "../tareas-vistas";
import { claveDia, diasConEventos, filasDelMes, LETRAS_DIAS } from "./anio";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function montarAnio(contenedor: HTMLElement, app: App): () => void {
  const f = app.fechas;
  const seccion = document.createElement("section");
  seccion.dataset.vista = "year";
  const raiz = el("div", "sfa-raiz");
  const rejilla = el("div", "sfa-rejilla");
  raiz.append(rejilla);
  seccion.append(raiz);
  contenedor.append(seccion);

  const pintar = () => {
    const hoy = ahora();
    const hc = f.componentes(hoy);
    const anio = f.componentes(app.estado.focusDate).year;
    const eventos = diasConEventos(f, app.tienda.visibleCalendars(), app.tienda.eventsByCalendar);
    const conTareas = app.ranuras.tareas !== null;
    const celdas: HTMLElement[] = [];
    for (let m = 1; m <= 12; m++) {
      const ancla = f.fecha(anio, m, 1);
      const celda = el("div", "sfa-celda");
      const tarjeta = el("div", "sfa-tarjeta");
      tarjeta.dataset.testid = `anio-mes-${m}`;
      const titulo = el("button", "sfa-boton sfa-mes", cap(f.monthName(ancla)));
      titulo.dataset.mes = String(m);
      if (hc.year === anio && hc.month === m) titulo.dataset.actual = "1";
      const letras = el("div", "sfa-letras");
      for (const l of LETRAS_DIAS) letras.append(el("span", "", l));
      const semanas = el("div", "sfa-semanas");
      for (const fila of filasDelMes(f, ancla)) {
        const sem = el("div", "sfa-semana");
        for (const dia of fila) {
          if (!dia) {
            sem.append(el("div", "sfa-vacio"));
            continue;
          }
          const clave = claveDia(f, dia);
          const b = el("button", "sfa-boton sfa-dia");
          b.dataset.fecha = clave;
          const t = conTareas ? tareasConFecha(app, dia) : null;
          if (eventos.has(clave) || (t && t.conHora.length + t.sinHora.length > 0)) b.dataset.ocupado = "1";
          if (f.isSameDay(dia, hoy)) b.dataset.hoy = "1";
          b.append(el("span", "sfa-num", f.dayNum(dia)), el("span", "sfa-punto"));
          sem.append(b);
        }
        semanas.append(sem);
      }
      tarjeta.append(titulo, letras, semanas);
      celda.append(tarjeta);
      celdas.push(celda);
    }
    rejilla.replaceChildren(...celdas);
  };

  rejilla.addEventListener("click", (ev) => {
    const boton = ev.target instanceof Element ? ev.target.closest<HTMLElement>("button") : null;
    if (!boton) return;
    if (boton.dataset.mes) {
      app.estado.poner({ focusDate: f.fecha(f.componentes(app.estado.focusDate).year, Number(boton.dataset.mes), 1) });
      app.estado.setMode("month");
    } else if (boton.dataset.fecha) {
      const [y, m, d] = boton.dataset.fecha.split("-").map(Number);
      app.estado.poner({ focusDate: f.fecha(y, m, d) });
      app.estado.setMode("day");
    }
  });

  const quitar = [
    app.estado.suscribir((c) => c.campos.has("focusDate") && pintar()),
    app.tienda.suscribir(pintar),
    app.ranuras.suscribirTareas(pintar),
  ];
  pintar();
  return () => {
    quitar.forEach((q) => q());
    seccion.remove();
  };
}
