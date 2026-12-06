import { NOMBRE_APP } from "../marca";
import { CAPTURAS, type Captura } from "./capturas";
import { NUMERO_DE_PASO, type ControladorConectar, type EstadoAsistente } from "./controlador";

type Hijo = Node | string | null | false | undefined;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<{ clase: string; testid: string; texto: string; [k: `data-${string}`]: string }> = {}, ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === "clase") el.className = v;
    else if (k === "testid") el.dataset.testid = v;
    else if (k === "texto") el.textContent = v;
    else el.setAttribute(k, v);
  }
  for (const c of hijos) if (c) el.append(c);
  return el;
}

function boton(texto: string, testid: string, alPulsar: () => unknown, principal = false, deshabilitado = false): HTMLButtonElement {
  const b = h("button", { clase: principal ? "cg-boton cg-boton--principal" : "cg-boton", testid, texto });
  b.type = "button";
  b.disabled = deshabilitado;
  b.addEventListener("click", () => void alPulsar());
  return b;
}

function enlace(texto: string, testid: string, alPulsar: () => unknown): HTMLButtonElement {
  const b = h("button", { clase: "cg-enlace", testid, texto });
  b.type = "button";
  b.addEventListener("click", () => void alPulsar());
  return b;
}

const lista = (...items: string[]) => h("ol", { clase: "cg-lista" }, ...items.map((t) => h("li", { texto: t })));

function capturas(cs: readonly Captura[]): HTMLElement {
  return h("div", { clase: "cg-capturas" }, ...cs.map((c, i) => {
    const img = h("img", { clase: "cg-captura", testid: "cg-captura" });
    img.src = c.src;
    img.alt = c.alt;
    img.loading = "lazy";
    return h("figure", {}, img, h("figcaption", { texto: `${i + 1}. ${c.alt}` }));
  }));
}

function contenido(e: EstadoAsistente, c: ControladorConectar): Hijo[] {
  const ocupado = e.ocupado !== null;
  switch (e.paso) {
    case "inicio":
      return [
        h("p", {}, e.reconectar
          ? `El permiso de la cuenta «${e.etiqueta}» dejó de funcionar. Vuelve a darlo: si tu llave sigue sirviendo, es un solo paso.`
          : `${NOMBRE_APP} necesita tu permiso para ver y cambiar tu Google Calendar. Son 3 pasos en páginas de Google y toman unos 5 minutos.`),
        h("ul", { clase: "cg-avisos" },
          h("li", { texto: "Usa tu Gmail personal: las cuentas de empresa o de colegio suelen bloquearlo." }),
          h("li", { texto: "Ten a mano tu contraseña de Google y tu celular, por si Google te pide confirmar que eres tú." })),
        h("div", { clase: "cg-acciones" },
          boton(e.ocupado === "red" ? "Revisando la conexión…" : "Empezar", "cg-empezar", () => c.empezar(), true, ocupado)),
      ];
    case "llave":
      return [
        lista(
          "Pulsa «Abrir Google». Se abre la página del modo personal con tu cuenta de Google.",
          "En «Tipo de aplicación» elige «App de escritorio».",
          "Marca «Acepto la Política…». Deja SIN marcar «Usar este cliente para un agente potenciado por IA».",
          "Pulsa «Continuar» y luego «Descargar JSON». Hazlo en ese momento: Google no vuelve a mostrar la llave.",
        ),
        h("div", { clase: "cg-acciones" }, boton("Abrir Google", "cg-abrir-llave", () => c.abrirEnlace("llave"), true)),
        h("p", { clase: "cg-espera", testid: "cg-estado-llave" },
          h("span", { clase: "cg-punto" }), "Esperando la llave en tu carpeta Descargas… No hay que arrastrar nada."),
        h("p", { clase: "cg-secundarias" },
          enlace("No alcancé a pulsar «Descargar JSON»", "cg-llave-perdida", () => c.llavePerdida()),
          enlace("Ya la había descargado antes", "cg-usar-reciente", () => c.buscar(true))),
        capturas(CAPTURAS.llave),
      ];
    case "calendario":
      return [
        e.llave && h("p", { clase: "cg-ok", testid: "cg-llave-recibida", texto: `✓ Llave recibida (${e.llave}).` }),
        lista(
          "Pulsa «Abrir Google». Toma solo el proyecto que acabas de crear (personal-mode-app).",
          "Pulsa «Siguiente» y luego «Habilitar».",
          "Cuando veas la confirmación, vuelve aquí y pulsa «Ya lo activé».",
        ),
        h("div", { clase: "cg-acciones" },
          boton("Abrir Google", "cg-abrir-calendario", () => c.abrirEnlace("calendario")),
          boton(e.ocupado === "guardando" ? "Guardando…" : "Ya lo activé", "cg-ya-active", () => c.yaActive(), true, ocupado)),
        capturas(CAPTURAS.calendario),
      ];
    case "permiso": {
      const campo = e.pedirEtiqueta && h("label", { clase: "cg-campo" },
        "Nombre corto para esta cuenta (por ejemplo, trabajo)",
        (() => {
          const i = h("input", { testid: "cg-etiqueta" });
          i.id = "cg-etiqueta";
          i.value = e.etiqueta;
          i.maxLength = 40;
          i.autocomplete = "off";
          i.disabled = ocupado;
          i.addEventListener("input", () => c.ponerEtiqueta(i.value));
          return i;
        })());
      return [
        campo,
        lista(
          "Pulsa «Dar permiso». Se abre Google en tu navegador.",
          "Elige la MISMA cuenta con la que creaste la llave.",
          "Google dirá que «personal-mode-app» quiere acceder: es tu llave. Pulsa «Continuar» y deja marcado el permiso del calendario.",
          `Vuelve a ${NOMBRE_APP}: termina solo.`,
        ),
        e.ocupado === "permiso"
          ? h("div", { clase: "cg-acciones" },
            h("p", { clase: "cg-espera", testid: "cg-esperando-google" }, h("span", { clase: "cg-punto" }), "Esperando a Google en tu navegador…"),
            boton("Cancelar", "cg-cancelar", () => c.cancelarPermiso()))
          : h("div", { clase: "cg-acciones" },
            boton(e.ocupado === "guardando" ? "Guardando…" : "Dar permiso", "cg-dar-permiso", () => c.darPermiso(), true, ocupado)),
        capturas(CAPTURAS.permiso),
      ];
    }
    case "listo":
      return [
        h("p", { clase: "cg-ok" }, `${NOMBRE_APP} ya puede ver y cambiar el calendario de `,
          h("strong", { testid: "cg-listo-email", texto: e.cuenta?.email ?? "" }), "."),
        e.llaveBorrada
          ? h("p", { testid: "cg-llave-borrada", texto: "Archivo borrado de Descargas." })
          : h("p", {}, `La llave quedó guardada en ${NOMBRE_APP}. Ya puedes borrar el archivo de tu carpeta Descargas. `,
            enlace("Borrar el archivo de Descargas", "cg-borrar-llave", () => c.borrarLlave())),
        h("div", { clase: "cg-acciones" },
          boton("Conectar otra cuenta", "cg-otra-cuenta", () => { c.cerrar(); c.abrir(); }),
          boton("Cerrar", "cg-cerrar-listo", () => c.cerrar(), true)),
      ];
  }
}

const TITULOS: Record<EstadoAsistente["paso"], string> = {
  inicio: "Conectar mi Google",
  llave: "Crea tu llave personal",
  calendario: "Activa el calendario",
  permiso: `Dale permiso a ${NOMBRE_APP}`,
  listo: "Listo",
};

export function montarAsistente(region: HTMLElement, c: ControladorConectar): () => void {
  const tarjeta = h("div", { clase: "cg-tarjeta" });
  tarjeta.setAttribute("role", "dialog");
  tarjeta.setAttribute("aria-modal", "true");
  tarjeta.setAttribute("aria-labelledby", "cg-titulo");
  const capa = h("div", { clase: "cg-capa", testid: "conectar-google" }, tarjeta);
  capa.dataset.visible = "false";
  region.append(capa);

  const pintar = (e: EstadoAsistente) => {
    capa.dataset.visible = String(e.abierto);
    if (!e.abierto) return tarjeta.replaceChildren();
    const enfocado = document.activeElement instanceof HTMLInputElement && tarjeta.contains(document.activeElement);
    const n = e.reconectar && !e.llave ? null : NUMERO_DE_PASO[e.paso];
    const cerrar = h("button", { clase: "cg-cerrar", testid: "cg-cerrar", texto: "×" });
    cerrar.type = "button";
    cerrar.setAttribute("aria-label", "Cerrar");
    cerrar.addEventListener("click", () => c.cerrar());
    const error = e.error && h("div", { clase: "cg-error", testid: "cg-error", "data-codigo": e.error.codigo },
      h("span", { texto: e.error.texto }),
      e.error.boton && boton(e.error.boton.texto, "cg-error-boton", () => c.accion(e.error!.boton!.accion)));
    if (error) error.setAttribute("role", "alert");
    tarjeta.dataset.paso = e.paso;
    tarjeta.replaceChildren(
      h("header", { clase: "cg-cabecera" },
        h("div", {},
          n !== null && h("div", { clase: "cg-numero", testid: "cg-numero", texto: `Paso ${n} de 3` }),
          (() => { const t = h("h2", { clase: "cg-titulo", texto: TITULOS[e.paso] }); t.id = "cg-titulo"; return t; })()),
        cerrar),
      error || "",
      h("div", { clase: "cg-cuerpo", testid: "cg-paso", "data-paso": e.paso }, ...contenido(e, c)),
    );
    if (enfocado) tarjeta.querySelector<HTMLInputElement>("input")?.focus();
  };

  const teclado = (ev: KeyboardEvent) => {
    if (!c.estado.abierto) return;
    ev.stopPropagation();
    if (ev.key === "Escape") { ev.preventDefault(); c.cerrar(); }
    else if (ev.key === "Enter" && ev.target instanceof HTMLInputElement && tarjeta.contains(ev.target)) {
      ev.preventDefault();
      void c.darPermiso();
    }
  };
  window.addEventListener("keydown", teclado, true);
  const quitar = c.suscribir(pintar);
  pintar(c.estado);
  return () => {
    quitar();
    window.removeEventListener("keydown", teclado, true);
    capa.remove();
  };
}
