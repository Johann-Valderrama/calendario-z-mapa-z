import { ultimoPunteroFueLapiz } from "../dial-tableta";
import { lateralDe } from "../lateral";
import { deltaEnPx, factorRueda, type Lienzo } from "../lienzo";
import { esMac } from "../plataforma";
import { CLASE_ESCALADA, VARIABLE_ESCALA, instalarEstilosEscala } from "./estilos";
import { CLAVE_ESCALA, acotarEscala, factorDeRueda, leerEscala, ordenDeTecla, sobreCromo } from "./modelo";

const almacen = (): Storage | null => { try { return localStorage; } catch { return null; } };

export class ZoomCromo {
  escala: number;
  private ctrlFisico = false;
  private puntero: { x: number; y: number } | null = null;
  private quitar: (() => void)[] = [];

  constructor(private lienzo: Lienzo) {
    instalarEstilosEscala();
    this.escala = leerEscala(almacen());
    this.aplicar();
    const en = <K extends keyof WindowEventMap>(tipo: K, f: (e: WindowEventMap[K]) => void, op: AddEventListenerOptions = { capture: true }) => {
      window.addEventListener(tipo, f, op);
      this.quitar.push(() => window.removeEventListener(tipo, f, op));
    };
    en("wheel", (e) => this.alRueda(e), { capture: true, passive: false });
    en("keydown", (e) => this.alTecla(e));
    en("keyup", (e) => { if (e.key === "Control") this.ctrlFisico = false; });
    en("blur", () => { this.ctrlFisico = false; }, { capture: false });
    en("pointermove", (e) => { this.puntero = { x: e.clientX, y: e.clientY }; });
    en("pointerdown", (e) => { this.puntero = { x: e.clientX, y: e.clientY }; });
    const salio = () => { this.puntero = null; };
    document.documentElement.addEventListener("pointerleave", salio);
    this.quitar.push(() => document.documentElement.removeEventListener("pointerleave", salio));
    this.quitar.push(lateralDe(lienzo)?.alCambiar(() => this.publicarLateral()) ?? (() => {}));
  }

  fijar(e: number): void {
    this.escala = acotarEscala(e);
    try { almacen()?.setItem(CLAVE_ESCALA, String(this.escala)); } catch { }
    this.aplicar();
    this.recolocarDesplegable();
  }

  escalar(factor: number): void { this.fijar(this.escala * factor); }

  private aplicar(): void {
    const c = this.lienzo.contenedor;
    c.style.setProperty(VARIABLE_ESCALA, String(this.escala));
    c.classList.toggle(CLASE_ESCALADA, this.escala !== 1);
    this.publicarLateral();
  }

  private publicarLateral(): void {
    const l = lateralDe(this.lienzo);
    if (l) this.lienzo.contenedor.style.setProperty("--sf-lateral-ancho", `${(l.abierto ? l.ancho : 0) * this.escala}px`);
  }

  private recolocarDesplegable(): void {
    const c = this.lienzo.contenedor;
    const d = c.querySelector<HTMLElement>('[data-testid="rail-desplegable"]');
    const capa = d?.parentElement;
    const tarjeta = c.querySelector('[data-testid="rail"]');
    const boton = d && c.querySelector(`[data-testid="rail-${d.dataset.grupo}"]`);
    if (!d || !capa || !tarjeta || !boton) return;
    const rr = capa.getBoundingClientRect(), tr = tarjeta.getBoundingClientRect(), br = boton.getBoundingClientRect();
    d.style.left = `${tr.right - rr.left + 6}px`;
    d.style.top = `${Math.max(8, Math.min(br.top - rr.top, rr.height - d.getBoundingClientRect().height - 8))}px`;
  }

  private alRueda(we: WheelEvent): void {
    const dial = !we.ctrlKey && !we.metaKey && ultimoPunteroFueLapiz();
    const f = dial
      ? factorRueda("zoom", deltaEnPx(we.deltaY, we.deltaMode, window.innerHeight))
      : factorDeRueda(we, this.ctrlFisico, esMac(), window.innerHeight);
    if (f === null || !(we.target instanceof Element) || !sobreCromo(we.target)) return;
    we.preventDefault();
    we.stopImmediatePropagation();
    this.escalar(f);
  }

  private alTecla(ke: KeyboardEvent): void {
    if (ke.key === "Control") this.ctrlFisico = true;
    const cmd = (esMac() ? ke.metaKey : ke.ctrlKey) && !ke.getModifierState("AltGraph");
    const orden = ordenDeTecla(ke.key, cmd);
    if (!orden || !this.punteroSobreCromo()) return;
    ke.preventDefault();
    ke.stopImmediatePropagation();
    if ("factor" in orden) this.escalar(orden.factor); else this.fijar(1);
  }

  private punteroSobreCromo(): boolean {
    return !!this.puntero && sobreCromo(document.elementFromPoint(this.puntero.x, this.puntero.y));
  }

  destruir(): void {
    for (const q of this.quitar) q();
    const c = this.lienzo.contenedor;
    c.classList.remove(CLASE_ESCALADA);
    c.style.removeProperty(VARIABLE_ESCALA);
    const l = lateralDe(this.lienzo);
    if (l) c.style.setProperty("--sf-lateral-ancho", `${l.abierto ? l.ancho : 0}px`);
  }
}
