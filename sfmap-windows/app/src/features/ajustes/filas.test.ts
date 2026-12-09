import { describe, expect, it } from "vitest";
import { forzarPlataforma } from "../plataforma";
import { gruposDeAtajos } from "./filas";

const herramientas = [{ tecla: "v", nombre: "Seleccionar" }, { tecla: "e", nombre: "Goma" }];

const ORIGINAL: Record<string, [string, string][]> = {
  Moverse: [
    ["Espacio + arrastrar", "Mover el lienzo"], ["Botón del medio", "Mover el lienzo"], ["Rueda / dos dedos", "Mover el lienzo"],
    ["Ctrl + rueda", "Acercar y alejar"], ["Mayús + 1", "Encuadrar"], ["Ctrl + 0", "Volver al 100%"],
  ],
  Seleccionar: [
    ["Clic", "Elegir"], ["Mayús + clic", "Sumar a la selección"], ["Arrastrar en vacío", "Marquesina"], ["Ctrl + A", "Todo"],
    ["Ctrl + Mayús + A", "El diagrama entero, desde una de sus piezas"], ["Ctrl + clic", "Abrir el enlace del elemento"],
  ],
  Goma: [
    ["E", "Coger la goma"], ["Rueda inferior de la tableta", "Tamaño"], ["[ y ]", "Tamaño, sin tableta"],
    ["Alt + barrer", "Quitar de lo marcado"], ["Alcance", "Tinta o Todo, en su panel del rail"],
  ],
  Editar: [
    ["Doble clic / Intro", "Escribir dentro"], ["Supr", "Eliminar"], ["Ctrl + Z / Ctrl + Mayús + Z", "Deshacer / rehacer"],
    ["Ctrl + D", "Duplicar"], ["Alt + arrastrar", "Duplicar arrastrando"], ["Ctrl + G / Ctrl + Mayús + G", "Agrupar / desagrupar"],
    ["Ctrl + K", "Recortar imagen · arrastra e Intro"], ["Ctrl + Mayús + L", "Bloquear"], ["Ctrl + [ / Ctrl + ]", "Una capa atrás / adelante"],
    ["Flechas", "Mover 1 px"], ["Mayús + flechas", "Mover 10 px"], ["Mayús al redimensionar", "Conservar proporción"],
    ["Mayús al girar", "Escalones de 15°"],
  ],
  Lienzo: [
    ["Ctrl + N", "Lienzo nuevo"], ["Ctrl + Mayús + N", "Carpeta nueva"], ["Ctrl + S", "Guardar ahora"], ["Ctrl + R", "Recargar"],
    ["Ctrl + E", "Exportar PNG"], ["T", "Tema claro / oscuro"], ["Ctrl + /", "Esta hoja"],
  ],
};

const PROPIAS = ["Ctrl + I", "Ctrl + Mayús + B", "Ctrl + AvPág / Ctrl + RePág", "Ctrl + ,", "Ctrl + / Ctrl −"];

describe("hoja de atajos contra la del original (main.swift:2126-2151)", () => {
  forzarPlataforma("windows");
  const g = gruposDeAtajos(herramientas);
  const filas = (titulo: string) => g.find((x) => x.titulo === titulo)?.filas ?? [];

  it("cada fila del original esta en la hoja (N de N)", () => {
    let n = 0;
    let total = 0;
    for (const [titulo, esperadas] of Object.entries(ORIGINAL)) {
      for (const [tecla, texto] of esperadas) {
        total++;
        if (filas(titulo).some((f) => f.tecla === tecla && f.texto === texto)) n++;
        else console.log(`falta en ${titulo}: ${tecla} / ${texto}`);
      }
    }
    expect(`${n} de ${total}`).toBe(`${total} de ${total}`);
  });

  it("la lista de lienzos del original (⌘\\) esta con su atajo real, Ctrl + Mayús + B", () => {
    expect(filas("Lienzo").some((f) => f.tecla === "Ctrl + Mayús + B" && f.texto.startsWith("Abrir la lista de lienzos"))).toBe(true);
  });

  it("las entradas propias se conservan y van marcadas; ninguna fila del original lo esta", () => {
    const todas = g.flatMap((x) => x.filas);
    expect(todas.filter((f) => f.propia).map((f) => f.tecla).sort()).toEqual([...PROPIAS].sort());
    for (const f of todas) expect(f.texto).not.toMatch(/de esta versión/);
    const originales = Object.values(ORIGINAL).flat().map(([t]) => t);
    for (const f of todas.filter((x) => x.propia)) expect(originales).not.toContain(f.tecla);
  });
});
