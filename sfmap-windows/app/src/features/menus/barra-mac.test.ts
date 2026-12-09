import { describe, expect, test, vi } from "vitest";
import { aceleradorDe, crearPuenteMac, planMac, VENTANA_DOBLE_MS, type ItemMac } from "./barra-mac";
import { GRUPOS } from "./entradas";

const propios = (): Extract<ItemMac, { tipo: "propio" }>[] =>
  planMac().flatMap((m) => m.items).filter((i): i is Extract<ItemMac, { tipo: "propio" }> => i.tipo === "propio");

describe("barra de menu de Mac", () => {
  test("cada entrada del ≡ esta en la barra, una vez, y los aceleradores llevan ⌘", () => {
    const enBarra = planMac().flatMap((m) => m.items).map((i) => (i.tipo === "propio" ? i.id : i.tipo === "predefinido" ? i.texto : null));
    const ids = propios().map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GRUPOS) {
      for (const e of g.entradas) {
        if (e === "---") continue;
        expect(enBarra.includes(e.id) || enBarra.includes(e.texto), e.id).toBe(true);
      }
    }
    expect(propios().every((i) => i.acelerador === undefined || i.acelerador.startsWith("CmdOrCtrl+") || i.id === "encuadrar")).toBe(true);
    expect(propios().some((i) => i.acelerador === "CmdOrCtrl+M")).toBe(false);
    expect(propios().find((i) => i.id === "salir")?.acelerador).toBe("CmdOrCtrl+Q");
  });

  test("la barra tiene los menus, los items y los rotulos de main.swift:1144-1227, mas Ocultar", () => {
    const lista = planMac().map((m) => [m.titulo, m.items.map((i) => (i.tipo === "separador" ? "-" : i.texto!))]);
    expect(lista).toEqual([
      ["Mapa Z", ["Acerca de Mapa Z", "Ajustes…", "-", "Ocultar Mapa Z", "Salir de Mapa Z"]],
      ["Archivo", ["Lienzo nuevo", "Carpeta nueva", "-", "Guardar ahora", "Recargar", "-", "Importar .sfmap…", "Descargar lienzo…", "Descargar plantilla…", "-", "Exportar PNG…"]],
      ["Edición", ["Deshacer", "Rehacer", "-", "Cortar", "Copiar", "Pegar", "Seleccionar todo", "-", "Traer al frente", "Una capa adelante", "Una capa atrás", "Enviar al fondo"]],
      ["Vista", ["Tamaño real", "Encuadrar", "-", "Tema claro / oscuro", "Lienzos", "Lienzo siguiente de la carpeta", "Lienzo anterior de la carpeta", "-", "Atajos"]],
    ]);
    expect(propios().find((i) => i.id === "encuadrar")).toMatchObject({ texto: "Encuadrar", acelerador: "Shift+1" });
  });

  test("el menu de la app trae Ocultar (⌘H nativo), Ajustes y Salir ⌘Q, como main.swift:1144-1227", () => {
    const app = planMac()[0].items;
    const ocultar = app.find((i) => i.tipo === "predefinido" && i.item === "Hide");
    expect(ocultar).toMatchObject({ texto: "Ocultar Mapa Z" });
    expect(app.findIndex((i) => i === ocultar)).toBeGreaterThan(app.findIndex((i) => i.tipo === "propio" && i.id === "ajustes"));
    expect(app.findIndex((i) => i === ocultar)).toBeLessThan(app.findIndex((i) => i.tipo === "propio" && i.id === "salir"));
  });

  test("en Mac Archivo no lleva Salir (va en el menu de la app) ni termina en un separador", () => {
    const archivo = planMac().find((m) => m.titulo === "Archivo")!;
    expect(archivo.items.some((i) => i.tipo === "propio" && i.id === "salir")).toBe(false);
    expect(archivo.items[archivo.items.length - 1].tipo).not.toBe("separador");
  });

  test("aceleradores: Ctrl pasa a ⌘, Mayus+1 se queda sin ⌘ y una tecla suelta no entra", () => {
    expect(aceleradorDe("Ctrl+Shift+]")).toBe("CmdOrCtrl+Shift+]");
    expect(aceleradorDe("Shift+1")).toBe("Shift+1");
    expect(aceleradorDe("1")).toBeUndefined();
    expect(aceleradorDe(undefined)).toBeUndefined();
  });

  test("puente: lanza el combo, hace lo nativo en un campo si nadie atendio, y descarta el eco", () => {
    let t = 0;
    const lanzar = vi.fn(() => false);
    const nativo = vi.fn();
    const ejecutar = vi.fn();
    const p = crearPuenteMac({ ejecutar, lanzar, nativo, enCampo: () => true, reloj: () => t });
    expect(p.alMenu("seleccionar-todo")).toBe(true);
    expect(lanzar).toHaveBeenCalledWith("Ctrl+A");
    expect(nativo).toHaveBeenCalledWith("selectAll");
    expect(p.alTecla(true)).toBe(true);
    t += VENTANA_DOBLE_MS + 1;
    expect(p.alTecla(true)).toBe(false);
    expect(p.alMenu("guardar")).toBe(false);
    t += VENTANA_DOBLE_MS + 1;
    expect(p.alMenu("acerca")).toBe(true);
    expect(ejecutar).toHaveBeenCalledWith(expect.objectContaining({ id: "acerca" }));
  });
});
