import type { Lienzo } from "../lienzo";
import type { Elemento } from "../modelo";
import { ajustesGoma, ponerGoma } from "../goma";
import { ajustesTinta, ponerTinta } from "../herramientas";
import { ajustarGrosor } from "../tinta-entrada";
import { abajo, arrastrar, arriba, arrastre } from "./conductor";
import { aVista, cargar, limpiar } from "./comun";
import { estadoParaSonda } from "./sonda";
import { Cuenta, traza } from "./traza";

const ESCENA: Elemento[] = [
  { id: "caja", type: "shape", shape: "rect", x: -260, y: -60, width: 160, height: 120, zIndex: 1 },
  {
    id: "trazo", type: "ink", x: 60, y: 0, width: 200, height: 2, size: 6, zIndex: 2,
    points: Array.from({ length: 21 }, (_, i) => ({ x: i * 10, y: 0, pressure: 0.5 })),
  },
];

export function pruebaGoma(l: Lienzo): void {
  const k = new Cuenta();
  const exigir = (q: string, c: boolean) => k.exigir(q, c);
  const gomaUsuario = ajustesGoma(), tintaUsuario = ajustesTinta();
  const z = (x: number, y: number) => aVista(l, { x, y });
  const montar = () => {
    limpiar(l);
    cargar(l, structuredClone(ESCENA));
    l.ponerHerramienta("eraser");
    ponerGoma({ grosor: 28, alcance: "tinta" });
  };

  montar();
  abajo(l, z(160, 0));
  exigir("con el botón abajo NADA se ha borrado todavía", l.elementos.length === 2);
  exigir("y el trazo ya está marcado", estadoParaSonda(l).includes("borrar(marcados: 1)"));
  arriba(l, z(160, 0));
  exigir("al soltar, el trazo se fue", !l.elementos.some((e) => e.type === "ink"));
  exigir("y la caja sigue ahí (alcance = tinta)", l.elementos.some((e) => e.id === "caja"));
  l.deshacer();
  exigir("un solo deshacer devuelve el trazo entero", l.elementos.length === 2);

  montar();
  abajo(l, z(160, 0));
  exigir("marcado antes de ⌥", estadoParaSonda(l).includes("marcados: 1"));
  arrastre(l, z(170, 0), { alt: true });
  exigir("⌥ lo devuelve a la vida", estadoParaSonda(l).includes("marcados: 0"));
  arriba(l, z(170, 0), { alt: true });
  exigir("y al soltar no se borró nada", l.elementos.length === 2);

  montar();
  ponerGoma({ grosor: 28, alcance: "todo" });
  arrastrar(l, z(-200, 0), z(-160, 0));
  exigir("con alcance todo, la caja se va", !l.elementos.some((e) => e.id === "caja"));

  montar();
  const tintaAntes = ajustesTinta().grosor;
  ajustarGrosor(l, 1);
  exigir("el dial subió el grosor de la goma", ajustesGoma().grosor > 28);
  exigir("y no tocó el del lápiz", ajustesTinta().grosor === tintaAntes);
  l.ponerHerramienta("pen");
  const gomaAntes = ajustesGoma().grosor;
  ajustarGrosor(l, 1);
  exigir("con el lápiz en la mano mueve la tinta", ajustesTinta().grosor > tintaAntes);
  exigir("y deja la goma como estaba", ajustesGoma().grosor === gomaAntes);

  limpiar(l);
  ponerGoma(gomaUsuario);
  ponerTinta(tintaUsuario);
  traza(`═══ PRUEBA DE LA GOMA: ${k.bien}/${k.pasos} ═══`);
}
