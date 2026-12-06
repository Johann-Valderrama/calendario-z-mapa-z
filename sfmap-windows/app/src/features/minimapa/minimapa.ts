import { aplicarVariables, instalarCromo } from "../barra-contextual";
import { ajustesDe } from "../ajustes";
import { lateralDe } from "../lateral";
import { puntosDe, type Lienzo, type Rect } from "../lienzo";
import { el as accesoModelo, type Elemento } from "../modelo";
import { conAlfa, nombreTinte, rolDe, temaDe, tinteDe } from "../tema";
import { ALTO, ANCHO, aMundo, aVista, minimapaVisible, mundoDe, transformar, visibleDe } from "./geometria";


const CSS = `
.sfm-placa{box-sizing:border-box;left:calc(var(--sf-lateral-ancho,0px) + 14px);bottom:14px;width:${ANCHO}px;height:${ALTO}px;border-radius:12px;touch-action:none;
  user-select:none;-webkit-user-select:none;z-index:30}
.sfm-placa[hidden]{display:none}
.sfm-visor{position:absolute;inset:5px;background:var(--sf-lienzo);pointer-events:none}
.sfm-svg{position:absolute;left:0;top:0;width:${ANCHO}px;height:${ALTO}px;display:block;cursor:default}
`;

function instalarCss(): void {
  if (document.getElementById("sfm-css")) return;
  const s = document.createElement("style");
  s.id = "sfm-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const NS = "http://www.w3.org/2000/svg";
const n1 = (x: number) => String(Math.round(x * 1000) / 1000);

export class Minimapa {
  readonly raiz: HTMLElement;
  private svg: SVGSVGElement;
  private formas: SVGGElement;
  private aqui: SVGRectElement;
  private quitar: (() => void)[] = [];
  private pendiente = 0;
  private soltar: (() => void) | null = null;
  private temaVisto: unknown;

  constructor(private lienzo: Lienzo) {
    instalarCromo();
    instalarCss();
    this.svg = document.createElementNS(NS, "svg");
    this.svg.setAttribute("class", "sfm-svg");
    this.svg.setAttribute("viewBox", `0 0 ${ANCHO} ${ALTO}`);
    this.svg.setAttribute("role", "img");
    this.svg.setAttribute("aria-label", "Minimapa. Pulsa o arrastra para mover la vista");
    this.svg.dataset.testid = "minimapa-dibujo";
    this.svg.innerHTML = `<defs><clipPath id="sfm-visor"><rect x="5" y="5" width="${ANCHO - 10}" height="${ALTO - 10}" rx="7"/></clipPath></defs>` +
      `<g clip-path="url(#sfm-visor)"><g data-testid="minimapa-formas"></g><rect data-testid="minimapa-aqui" fill="none" stroke-width="1.5"></rect></g>`;
    this.formas = this.svg.querySelector("g[data-testid='minimapa-formas']") as SVGGElement;
    this.aqui = this.svg.querySelector("rect[data-testid='minimapa-aqui']") as SVGRectElement;
    const visor = document.createElement("div");
    visor.className = "sf-visor sfm-visor";
    this.raiz = document.createElement("div");
    this.raiz.className = "sf-tarjeta sfm-placa";
    this.raiz.dataset.testid = "minimapa";
    this.raiz.append(visor, this.svg);
    lienzo.contenedor.append(this.raiz);

    this.temaVisto = lienzo.tema;
    this.aplicarTema();
    this.actualizarVisibilidad();
    this.svg.addEventListener("pointerdown", (ev) => this.arrastrar(ev));

    const lat = lateralDe(lienzo);
    const aj = ajustesDe(lienzo);
    const ro = new ResizeObserver(() => this.actualizarVisibilidad());
    ro.observe(lienzo.contenedor);
    this.quitar.push(
      () => ro.disconnect(),
      lienzo.on("camara", () => this.pedir()),
      lienzo.on("documento", () => this.pedir()),
      lienzo.on("pagina", () => this.pedir()),
      lienzo.on("seleccion", () => this.pedir()),
      lienzo.on("cuadro", () => {
        if (lienzo.tema === this.temaVisto) return;
        this.temaVisto = lienzo.tema;
        this.aplicarTema();
        this.pedir();
      }),
    );
    if (lat) this.quitar.push(lat.alCambiar(() => this.actualizarVisibilidad()));
    if (aj) this.quitar.push(aj.preferencias.alCambiar((c) => { if (c === "minimapa") this.actualizarVisibilidad(); }));
    this.pedir();
  }

  destruir(): void {
    cancelAnimationFrame(this.pendiente);
    this.soltar?.();
    for (const q of this.quitar) q();
    this.raiz.remove();
  }

  get visible(): boolean { return !this.raiz.hidden; }

  private actualizarVisibilidad(): void {
    const activado = ajustesDe(this.lienzo)?.preferencias.minimapa ?? true;
    const panel = lateralDe(this.lienzo)?.abierto ?? false;
    const v = minimapaVisible(activado, panel, this.lienzo.contenedor.clientWidth || window.innerWidth);
    if (v === !this.raiz.hidden) return;
    this.raiz.hidden = !v;
    if (v) this.pedir();
  }

  private aplicarTema(): void { aplicarVariables(this.raiz, temaDe(this.lienzo.tema)); }

  private pedir(): void {
    if (this.pendiente || this.raiz.hidden) return;
    this.pendiente = requestAnimationFrame(() => { this.pendiente = 0; this.dibujar(); });
  }

  private vista() { return { ancho: this.lienzo.camara.ancho, alto: this.lienzo.camara.alto }; }

  private mundo(): Rect | null {
    return mundoDe(this.lienzo.elementos.map((e) => this.lienzo.cajaVisual(e)), this.lienzo.camara, this.vista());
  }

  private arrastrar(ev: PointerEvent): void {
    this.soltar?.();
    const id = ev.pointerId;
    try { this.svg.setPointerCapture(id); } catch { }
    const seguir = (e: PointerEvent) => { if (e.pointerId !== id) return; if (e.buttons === 0) this.soltar?.(); else this.irA(e); };
    const fin = (e: PointerEvent) => { if (e.pointerId === id) this.soltar?.(); };
    window.addEventListener("pointermove", seguir, true);
    window.addEventListener("pointerup", fin, true);
    window.addEventListener("pointercancel", fin, true);
    this.soltar = () => {
      window.removeEventListener("pointermove", seguir, true);
      window.removeEventListener("pointerup", fin, true);
      window.removeEventListener("pointercancel", fin, true);
      try { this.svg.releasePointerCapture(id); } catch { }
      this.soltar = null;
    };
    this.irA(ev);
  }

  private irA(ev: PointerEvent): void {
    const m = this.mundo();
    if (!m) return;
    const r = this.svg.getBoundingClientRect();
    const p = aMundo({ x: ev.clientX - r.left, y: ev.clientY - r.top }, transformar(m));
    this.lienzo.camara.poner({ x: p.x, y: p.y });
  }

  private dibujar(): void {
    const m = this.mundo();
    if (!m) { this.formas.innerHTML = ""; return; }
    const t = temaDe(this.lienzo.tema);
    const tr = transformar(m);
    const elegidos = this.lienzo.seleccion.conjunto;
    const ordenados = [...this.lienzo.elementos].sort((a, b) => accesoModelo.z(a) - accesoModelo.z(b));
    this.formas.innerHTML = ordenados.map((e) => this.forma(e, tr, t, elegidos.has(accesoModelo.id(e)))).join("");
    const v = aVista(visibleDe(this.lienzo.camara, this.vista()), tr);
    const a = this.aqui;
    a.setAttribute("x", n1(v.x + 0.75));
    a.setAttribute("y", n1(v.y + 0.75));
    a.setAttribute("width", n1(Math.max(0, v.width - 1.5)));
    a.setAttribute("height", n1(Math.max(0, v.height - 1.5)));
    a.setAttribute("rx", "2");
    a.setAttribute("stroke", t.acento);
    a.setAttribute("fill", conAlfa(t.acento, 0.1));
  }

  private forma(e: Elemento, tr: ReturnType<typeof transformar>, t: ReturnType<typeof temaDe>, elegido: boolean): string {
    const r = aVista(this.lienzo.cajaVisual(e), tr);
    if (!(r.x + r.width > 0 && r.x < ANCHO && r.y + r.height > 0 && r.y < ALTO)) return "";
    const tipo = accesoModelo.tipo(e);
    const id = accesoModelo.id(e).replace(/[^\w-]/g, "");
    const caja = `x="${n1(r.x)}" y="${n1(r.y)}" width="${n1(r.width)}" height="${n1(r.height)}"`;
    if (tipo === "connector") {
      const pts = puntosDe(e.points);
      if (pts.length < 2) return "";
      const d = pts.map((p) => `${n1(p.x * tr.escala + tr.dx)},${n1(p.y * tr.escala + tr.dy)}`).join(" ");
      return `<polyline data-id="${id}" data-tipo="connector" points="${d}" fill="none" stroke="${conAlfa(t.pieTexto, 0.35)}" stroke-width="0.6"/>`;
    }
    if (tipo === "frame") {
      const tin = tinteDe(nombreTinte(e), t);
      return `<rect data-id="${id}" data-tipo="frame" ${caja} rx="2" fill="${tin.relleno}" stroke="${conAlfa(tin.filo, 0.6)}" stroke-width="0.8"/>`;
    }
    const color = elegido ? t.acento : conAlfa(rolDe(t, accesoModelo.rol(e)).trazo.color, 0.55);
    return `<rect data-id="${id}" data-tipo="${tipo}"${elegido ? ' data-elegido="true"' : ""} ${caja} rx="1.5" fill="${color}"/>`;
  }
}
