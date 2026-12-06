import type { Lienzo, SesionPagina } from "../lienzo";
import { crear, type Elemento } from "../modelo";
import { medidorCanvas } from "../edicion";
import { cerrarEditor } from "../editor-texto";
import { railDe } from "../herramientas";
import { lateralDe } from "../lateral";
import { barraDe } from "../barra-contextual";
import { ajustesDe, type ModoTema } from "../ajustes";
import { sobreCromo } from "../zoom-cromo";
import { puertosDe } from "../superposiciones";
import { puntosDe } from "../lienzo";
import { arrastrar, arrastre, abajo, clic, clicLienzo, mover, teclear } from "./conductor";
import { aVista, cargar, centroCaja, figura, limpiar, luego, tipo } from "./comun";
import { estadoParaSonda } from "./sonda";
import { traza } from "./traza";
import { gauntlet } from "./gauntlet";
import { pruebaGoma } from "./goma";
import { pruebaOpsroom } from "./opsroom";
import { pruebaCentroDeMando, type OpcionesCentroDeMando } from "./centro-de-mando";
import { barraPanelFueraDePantalla } from "./barra-panel";
import { sondaDeTinta } from "./sonda-tinta";
import { entornoReal, type Entorno } from "../hojas-dev";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface App { lienzo: Lienzo; sesion: SesionPagina }
export interface Opciones extends OpcionesCentroDeMando { entorno?: Entorno }

let cerrando = false;

const porTestid = (raiz: ParentNode, id: string) => raiz.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function clicRail(l: Lienzo, grupo: string, enPunto: boolean): void {
  const b = railDe(l) && porTestid(railDe(l)!.raiz, `rail-${grupo}`);
  if (!b) return;
  const r = b.getBoundingClientRect();
  clic(b, enPunto ? { x: r.width - 8, y: r.height - 8 } : { x: r.width / 2, y: r.height / 2 });
}

const ancho = (e: Element | null) => Math.trunc(e?.getBoundingClientRect().width ?? 0);
const alto = (e: Element | null) => Math.trunc(e?.getBoundingClientRect().height ?? 0);
const zoomCromo = () => (window as unknown as { __sfmapZoomCromo?: { fijar(e: number): void } }).__sfmapZoomCromo;

function cromoEn(x: number, y: number): boolean { return sobreCromo(document.elementFromPoint(x, y)); }

function crearYEscribir(l: Lienzo, de: { x: number; y: number }, a: { x: number; y: number }, texto: string): void {
  arrastrar(l, de, a);
  teclear(texto);
  cerrarEditor(l, true);
}

export function correrEscena(nombre: string, app: App, op: Opciones = {}): void {
  const l = app.lienzo;
  traza(`escena: ${nombre}`);
  for (const t of [4, 6, 8]) luego(t, () => { if (!cerrando) traza(`sonda +${t}s · ${estadoParaSonda(l)}`); });

  switch (nombre) {
    case "rail":
      l.ponerHerramienta("rect");
      luego(0.3, () => clicRail(l, "formas", false));
      break;

    case "ajustes": {
      const lat = lateralDe(l);
      if (lat && !lat.abierto) lat.alternar();
      luego(0.5, () => {
        const W = window.innerWidth, H = window.innerHeight;
        traza(`AJUSTES cromo(header)=${cromoEn(W / 2, 20)} cromo(panel)=${cromoEn(40, H / 2)} cromo(lienzo)=${cromoEn(W / 2 + 200, H / 2)}`);
        const rail = document.querySelector('[data-testid="rail"]'), banda = document.querySelector('[data-testid="header-banda"]');
        const antes = ancho(rail), bandaAntes = alto(banda);
        zoomCromo()?.fijar(1.3);
        traza(`AJUSTES rail ${antes}→${ancho(rail)} px · banda ${bandaAntes}→${alto(banda)} px con escala 1.3`);
        zoomCromo()?.fijar(1.0);
        lat?.ponerAncho(390);
        traza(`AJUSTES panel ancho→${ancho(document.querySelector('[data-testid="lateral"]'))} tras arrastre a x=390`);
        lat?.ponerAncho(300);
        traza(`AJUSTES asa presente=${!!document.querySelector('[data-testid="lateral-agarre"]')}`);
      });
      break;
    }

    case "tinta":
      l.ponerHerramienta("pen");
      luego(0.3, () => clicRail(l, "tinta", false));
      break;

    case "figura":
      limpiar(l);
      l.ponerHerramienta("rect");
      luego(0.4, () => {
        arrastrar(l, { x: 520, y: 300 }, { x: 860, y: 480 });
        luego(0.4, () => {
          teclear("Videos YT");
          luego(0.3, () => cerrarEditor(l, true));
        });
      });
      break;

    case "barra":
      limpiar(l);
      l.ponerHerramienta("rect");
      luego(0.3, () => {
        arrastrar(l, { x: 480, y: 330 }, { x: 820, y: 500 });
        luego(0.3, () => {
          teclear("Contorno");
          cerrarEditor(l, true);
          luego(0.5, () => {
            const raiz = barraDe(l)?.raiz;
            const b = raiz ? [...raiz.querySelectorAll<HTMLElement>("button")].find((x) => x.getAttribute("aria-label") === "Contorno") : undefined;
            if (b) { const r = b.getBoundingClientRect(); clic(b, { x: r.width / 2, y: r.height / 2 }); }
          });
        });
      });
      break;

    case "puerto":
      limpiar(l);
      l.ponerHerramienta("rect");
      luego(0.3, () => {
        crearYEscribir(l, { x: 300, y: 340 }, { x: 560, y: 480 }, "Origen");
        l.ponerHerramienta("seleccionar");
        luego(0.4, () => {
          mover(l, { x: 573, y: 410 });
          luego(0.3, () => {
            arrastrar(l, { x: 573, y: 410 }, { x: 900, y: 412 });
            luego(0.4, () => {
              teclear("Siguiente");
              luego(0.3, () => cerrarEditor(l, true));
            });
          });
        });
      });
      break;

    case "puerto-medio":
      limpiar(l);
      l.ponerHerramienta("rect");
      luego(0.3, () => {
        crearYEscribir(l, { x: 300, y: 340 }, { x: 560, y: 480 }, "Origen");
        l.ponerHerramienta("seleccionar");
        luego(0.4, () => {
          mover(l, { x: 573, y: 410 });
          luego(0.3, () => {
            abajo(l, { x: 573, y: 410 });
            for (let i = 1; i <= 5; i++) arrastre(l, { x: 573 + (880 - 573) * (i / 5), y: 410 + 6 * (i / 5) });
          });
        });
      });
      break;

    case "surtido": {
      limpiar(l);
      const z = l.zSiguiente;
      const formas = ["rect", "ellipse", "diamond", "triangle", "hexagon", "pill", "star", "arrow"];
      const els: Elemento[] = formas.map((f, i) =>
        figura(f, { x: (i % 4) * 210 - 400, y: Math.trunc(i / 4) * 150 - 320, width: 180, height: 120 }, z + i, f));
      els.push(crear.nota({ x: -300, y: 30 }, z + 20, "una nota adhesiva", medidorCanvas));
      els.push(crear.textoLibre({ x: -60, y: -30 }, z + 21, "Un bloque de texto libre que envuelve solo.", medidorCanvas, 300));
      els.push(crear.tabla({ x: 330, y: 70 }, [["Pieza", "Estado"], ["motor", "vivo"], ["sensor", "falta"]], z + 22, medidorCanvas));
      els.push(crear.codigo({ x: -290, y: 250 }, "func medir() -> Double {\n  return ancho\n}", z + 23));
      els.push({ ...crear.seccion({ x: -460, y: -400, width: 900, height: 330 }, "Las figuras"), tint: "morado" } as Elemento);
      cargar(l, els);
      luego(0.2, () => l.encuadrar());
      break;
    }

    case "paginas":
      luego(0.2, () => {
        const lat = lateralDe(l);
        if (!lat) return;
        if (!lat.abierto) lat.ponerAbierto(true);
        const raices = lat.carpetas.filter((c) => c.madre == null).sort((a, b) => lat.orden(a.nombre, b.nombre));
        lat.ponerEspacio(raices[0]?.id ?? null);
        for (const c of lat.carpetas) lat.abrirCarpeta(c.id);
      });
      break;

    case "espacios":
      luego(0.2, () => {
        const lat = lateralDe(l);
        if (!lat) return;
        if (!lat.abierto) lat.ponerAbierto(true);
        lat.ponerEspacio(null);
      });
      break;

    case "oscuro":
    case "claro":
      luego(0.2, () => ajustesDe(l)?.preferencias.ponerTema(nombre as ModoTema));
      break;

    case "nota":
      limpiar(l);
      l.ponerHerramienta("sticky");
      luego(0.4, () => clicLienzo(l, { x: 620, y: 400 }));
      break;

    case "conectar-medio":
      limpiar(l);
      luego(0.3, () => {
        const a = figura("rect", { x: -430, y: -70, width: 190, height: 130 }, 1, "Origen");
        const b = figura("rect", { x: 190, y: -70, width: 190, height: 130 }, 2, "Destino");
        cargar(l, [a, b]);
        l.camara.poner({ x: 0, y: 0, zoom: 1 });
        l.ponerHerramienta("seleccionar");
        luego(0.4, () => {
          const z = l.camara.zoom;
          const puerto = aVista(l, puertosDe(l.elementos[0], z).find((q) => q.id === "e")!.p);
          const centro = aVista(l, centroCaja(l.elementos[1]));
          mover(l, puerto);
          luego(0.3, () => {
            abajo(l, puerto);
            for (let i = 1; i <= 5; i++) {
              const t = i / 5;
              arrastre(l, { x: puerto.x + (centro.x - puerto.x) * t, y: puerto.y + (centro.y - puerto.y) * t });
            }
          });
        });
      });
      break;

    case "diagonal": {
      limpiar(l);
      const da = figura("rect", { x: -420, y: -330, width: 300, height: 340 }, 1, "A");
      const db = figura("rect", { x: 40, y: 120, width: 300, height: 360 }, 2, "B");
      cargar(l, [da, db]);
      l.camara.poner({ x: -60, y: -60, zoom: 0.9 });
      l.ponerHerramienta("connector");
      luego(0.6, () => {
        arrastrar(l, aVista(l, centroCaja(da)), aVista(l, centroCaja(db)));
        l.ponerHerramienta("seleccionar");
        const c = l.elementos.find((e) => tipo(e) === "connector");
        if (c) traza(`diagonal · ruta ${puntosDe(c.points).map((p) => `(${Math.trunc(p.x)},${Math.trunc(p.y)})`).join(" → ")}`);
        l.seleccion.poner([String(da.id)]);
        const cd = centroCaja(da);
        mover(l, aVista(l, { x: cd.x + Number(da.width) / 2 + 14, y: cd.y + Number(da.height) / 2 + 14 }));
        l.redibujar();
      });
      break;
    }

    case "flechas":
      l.ponerHerramienta("connector");
      luego(0.4, () => clicRail(l, "conector", true));
      break;

    case "prueba":
      void gauntlet(l, op.entorno ?? entornoReal);
      break;

    case "sonda-tinta":
      void sondaDeTinta(l, op.entorno ?? entornoReal).then(() => luego(1, () => {
        cerrando = true;
        void getCurrentWindow().close().catch(() => undefined);
      }));
      break;

    case "goma":
      pruebaGoma(l);
      break;

    case "opsroom":
      void pruebaOpsroom(l);
      break;

    case "centro-de-mando":
      void pruebaCentroDeMando(l, op);
      break;

    case "barra-panel":
      void barraPanelFueraDePantalla(op.entorno ?? entornoReal);
      break;

    default:
      traza(`escena desconocida: ${nombre}`);
  }
}
