import { fuenteCss } from "../pintor-texto";
import type { Tema } from "../tema";
import type { Bloque, Trozo } from "./markdown";

export const ALTO_MONTSERRAT = 1.219;
export const ALTO_MONO = 1.32;
const MULT_CUERPO = 1.34;

export interface OpcionesRender { tema: Tema; escala: number; ancho: number }

export const pasoDeTabla = (ancho: number, columnas: number): number => Math.max(90, Math.min(230, (ancho - 30) / columnas));

export const siguienteTab = (x: number, paso: number): number => (Math.floor(x / paso) + 1) * paso;

export const tamanoTitulo = (nivel: number): number => [26, 20, 16, 14, 13, 12][Math.min(nivel, 5) - 1];

let lienzoMedida: CanvasRenderingContext2D | null = null;
function anchoTexto(texto: string, font: string): number {
  lienzoMedida ??= document.createElement("canvas").getContext("2d");
  if (!lienzoMedida) return texto.length * 7;
  lienzoMedida.font = font;
  return lienzoMedida.measureText(texto).width;
}

const nodo = (clase: string, estilo: Record<string, string> = {}): HTMLDivElement => {
  const n = document.createElement("div");
  n.className = clase;
  Object.assign(n.style, estilo);
  return n;
};
const px = (n: number) => `${Math.round(n * 1000) / 1000}px`;

function fuenteDe(t: Trozo, base: number, peso: number, escala: number): string {
  return fuenteCss(t.codigo ? "jetbrains-mono" : "montserrat", t.negrita ? Math.max(peso, 700) : peso, (t.codigo ? base * 0.94 : base) * escala, t.cursiva);
}

function pegar(padre: HTMLElement, trozos: Trozo[], base: number, peso: number, color: string, o: OpcionesRender): void {
  for (const t of trozos) {
    const s = document.createElement("span");
    s.textContent = t.texto;
    s.style.font = fuenteDe(t, base, peso, o.escala);
    s.style.lineHeight = "inherit";
    s.style.color = t.codigo || t.liga !== null ? o.tema.acento : color;
    if (t.liga !== null) {
      s.style.textDecoration = "underline";
      s.dataset.liga = t.liga;
      s.dataset.testid = "doc-liga";
    }
    padre.append(s);
  }
}

function lineaTabla(celdas: Trozo[][], cabecera: boolean, paso: number, o: OpcionesRender): HTMLElement {
  const alto = 1.2 * ALTO_MONTSERRAT * 12 * o.escala;
  const fila = nodo(cabecera ? "sfd-fila sfd-tabla-cabeza" : "sfd-fila", { height: px(alto), marginBottom: "3px", lineHeight: px(alto) });
  let x = 0;
  celdas.forEach((c, j) => {
    const celda = nodo("sfd-celda", { left: px(x) });
    const peso = cabecera ? 700 : 500;
    pegar(celda, c, 12, peso, cabecera ? o.tema.tituloTexto : o.tema.cuerpoTexto, o);
    fila.append(celda);
    const w = c.reduce((a, t) => a + anchoTexto(t.texto, fuenteDe(t, 12, peso, o.escala)), 0);
    if (j < celdas.length - 1) x = siguienteTab(x + w, paso);
  });
  return fila;
}

export function renderizar(bloques: Bloque[], o: OpcionesRender): HTMLElement {
  const raiz = nodo("sfd-doc");
  const { tema, escala } = o;
  const lh = (base: number, mult: number) => px(mult * ALTO_MONTSERRAT * base * escala);

  bloques.forEach((b, i) => {
    switch (b.tipo) {
      case "ficha": {
        const caja = nodo("sfd-ficha", { marginBottom: "4px" });
        caja.style.setProperty("--sfd-fondo", tema.roles.sticky.relleno);
        for (const [k, v] of b.pares) {
          const p = nodo("sfd-p", { paddingLeft: "14px", marginBottom: "4px", lineHeight: lh(12, MULT_CUERPO) });
          const clave = document.createElement("span");
          clave.textContent = `${k.toUpperCase()}  `;
          clave.style.font = fuenteCss("jetbrains-mono", 700, 10 * escala, false);
          clave.style.lineHeight = "inherit";
          clave.style.letterSpacing = "0.6px";
          clave.style.color = tema.pieTexto;
          const valor = document.createElement("span");
          valor.textContent = [...v].slice(0, 400).join("");
          valor.style.font = fuenteCss("montserrat", 500, 12 * escala, false);
          valor.style.lineHeight = "inherit";
          valor.style.color = tema.cuerpoTexto;
          p.append(clave, valor);
          caja.append(p);
        }
        (caja.lastElementChild as HTMLElement | null)?.style.setProperty("margin-bottom", "0");
        raiz.append(caja, nodo("sfd-salto", { height: px(4 * escala * ALTO_MONTSERRAT) }));
        break;
      }
      case "titulo": {
        const tam = tamanoTitulo(b.nivel);
        const p = nodo(b.nivel === 1 ? "sfd-p sfd-h1" : "sfd-p", {
          marginTop: px(i === 0 ? 0 : b.nivel <= 2 ? 18 : 16), marginBottom: b.nivel >= 3 ? "8px" : "7px", lineHeight: lh(tam, 1.18),
          top: px(b.nivel === 1 ? 4 : b.nivel === 2 ? 3 : 0),
        });
        pegar(p, b.trozos, tam, b.nivel <= 2 ? 800 : 700, tema.tituloTexto, o);
        raiz.append(p);
        break;
      }
      case "parrafo": {
        const p = nodo("sfd-p", { marginBottom: "11px", lineHeight: lh(13.5, MULT_CUERPO) });
        pegar(p, b.trozos, 13.5, 500, tema.cuerpoTexto, o);
        raiz.append(p);
        break;
      }
      case "punto": {
        const sangria = 18 + b.nivel * 18;
        const p = nodo("sfd-p", { paddingLeft: px(sangria), textIndent: px(-14), marginBottom: "4.3px", lineHeight: lh(13.5, MULT_CUERPO) });
        const vineta = document.createElement("span");
        vineta.textContent = b.orden !== null ? `${b.orden}. ` : b.nivel === 0 ? "•  " : "–  ";
        vineta.style.font = fuenteCss("montserrat", 700, 13.5 * escala, false);
        vineta.style.lineHeight = "inherit";
        vineta.style.color = b.orden === null ? tema.acento : tema.pieTexto;
        p.append(vineta);
        pegar(p, b.trozos, 13.5, 500, tema.cuerpoTexto, o);
        raiz.append(p);
        break;
      }
      case "cita": {
        const p = nodo("sfd-p sfd-cita", { paddingLeft: "20px", marginTop: "8px", marginBottom: "12px", lineHeight: lh(13, MULT_CUERPO) });
        p.style.setProperty("--sfd-barra", tema.acento);
        pegar(p, b.trozos, 13, 500, tema.pieTexto, o);
        raiz.append(p);
        break;
      }
      case "codigo": {
        const bloque = nodo("sfd-p sfd-codigo", { marginTop: "8px", marginBottom: "12px" });
        bloque.style.setProperty("--sfd-fondo", tema.roles.sensor.relleno);
        const lineas = b.cuerpo.split("\n");
        lineas.forEach((texto, k) => {
          const l = nodo("sfd-codigo-linea", {
            paddingLeft: "14px", marginTop: k === 0 ? "0" : "8px", marginBottom: k === lineas.length - 1 ? "0" : "12px",
            font: fuenteCss("jetbrains-mono", 500, 11.5 * escala, false), color: tema.cuerpoTexto,
          });
          l.style.lineHeight = px(ALTO_MONO * 11.5 * escala + 1);
          l.style.minHeight = l.style.lineHeight;
          l.textContent = texto;
          bloque.append(l);
        });
        raiz.append(bloque);
        break;
      }
      case "regla": {
        const r = nodo("sfd-regla", { height: lh(2, MULT_CUERPO), margin: "10px 0" });
        r.style.setProperty("--sfd-reticula", tema.reticula);
        raiz.append(r);
        break;
      }
      case "tabla": {
        const cols = Math.max(b.cabeza.length, ...b.filas.map((f) => f.length), 0);
        if (cols === 0) break;
        const paso = pasoDeTabla(o.ancho, cols);
        const cuerpo = nodo("sfd-tabla");
        cuerpo.style.setProperty("--sfd-fondo", tema.roles.tray.relleno);
        cuerpo.style.setProperty("--sfd-reticula", tema.reticula);
        cuerpo.append(lineaTabla(b.cabeza, true, paso, o));
        for (const f of b.filas) cuerpo.append(lineaTabla(f, false, paso, o));
        raiz.append(cuerpo, nodo("sfd-salto", { height: px(4 * escala * ALTO_MONTSERRAT) }));
        break;
      }
    }
  });
  return raiz;
}
