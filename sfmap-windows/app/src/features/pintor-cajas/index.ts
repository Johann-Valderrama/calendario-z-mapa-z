import { TIPOS_ELEMENTO, el, type Elemento } from "../modelo";
import { cajaDePuntos, registrarPintor, registrarSuperposicion, type InfoPintado } from "../lienzo";


let dibujadas = 0;
let ultimoCuadro = 0;

const COLOR: Record<string, string> = {
  frame: "#8C27F1", text: "#2563eb", shape: "#16a34a", image: "#d97706", connector: "#dc2626", ink: "#db2777",
};

function pintarCaja(ctx: CanvasRenderingContext2D, e: Elemento, info: InfoPintado) {
  const t = el.tipo(e);
  const r = t === "connector" ? cajaDePuntos(e.points) : { x: el.x(e), y: el.y(e), width: el.ancho(e), height: el.alto(e) };
  if (!r) return;
  ctx.strokeStyle = COLOR[t] ?? "#78716c";
  ctx.lineWidth = 1.5 / info.zoom;
  ctx.strokeRect(r.x, r.y, r.width, r.height);
  dibujadas++;
}

export function activarPintorCajas(): () => void {
  const quitar = TIPOS_ELEMENTO.map((t) =>
    registrarPintor(t, { capa: t === "frame" ? "seccion" : t === "connector" ? "conector" : "contenido", girar: t !== "connector", pintar: pintarCaja }));
  quitar.push(registrarSuperposicion({
    id: "pintor-cajas:cuenta", orden: 10_000, espacio: "pantalla",
    pintar: () => { ultimoCuadro = dibujadas; dibujadas = 0; },
  }));
  return () => quitar.forEach((f) => f());
}

export const cajasUltimoCuadro = () => ultimoCuadro;
