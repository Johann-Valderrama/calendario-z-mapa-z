import { afterEach, describe, expect, test } from "vitest";
import { fijarReloj, type EntradaTecla } from "../app";
import { almacenMemoria, appDePrueba, fechasEjemplo } from "../app/pruebas";
import {
  borradorAhora, borradorDeFantasma, diaEnX, etiquetaMinutos, fantasmaArrastre, fantasmaDobleClic, minutosEnY,
} from "./crear";
import { activarRejilla } from "./index";

afterEach(() => fijarReloj(null));
const kit = fechasEjemplo();
const COL = 200;
const PERSONAL = "personal@ejemplo.test";

function tecla(key: string, o: Partial<EntradaTecla> = {}): EntradaTecla {
  return { tecla: key, codigo: `Key${key.toUpperCase()}`, ctrl: false, shift: false, alt: false, meta: false, repetida: false, enCampo: false, ...o };
}

describe("posición → día y minutos (B-1.1, B-1.3)", () => {
  test("columna = Int((x − 56) / col) acotada", () => {
    expect(diaEnX(56, COL, 7)).toBe(0);
    expect(diaEnX(255.9, COL, 7)).toBe(0);
    expect(diaEnX(256, COL, 7)).toBe(1);
    expect(diaEnX(5000, COL, 7)).toBe(6);
  });
  test("imán de 15 min con el redondeo de Swift (mitad lejos de cero)", () => {
    expect(minutosEnY(0, 60, 0)).toBe(0);
    expect(minutosEnY(607, 60, 0)).toBe(600);
    expect(minutosEnY(607.5, 60, 0)).toBe(615);
    expect(minutosEnY(-7.5, 60, 0)).toBe(-15);
    expect(minutosEnY(100, 80, 5)).toBe(375);
  });
});

describe("doble clic (B-1.1, B-1.2)", () => {
  test("60 min desde el clic redondeado, en la columna pulsada", () => {
    expect(fantasmaDobleClic(56 + 2 * COL + 10, 14 * 60 + 8, COL, 7, 60, 0)).toEqual({ diaIdx: 2, inicioMin: 840 + 15, finMin: 915 });
  });
  test("en el gutter no hay fantasma", () => {
    expect(fantasmaDobleClic(55.9, 600, COL, 7, 60, 0)).toBeNull();
  });
});

describe("arrastre (B-1.3, duda 7)", () => {
  test("hacia abajo y hacia arriba dan el mismo rango; mínimo 15 min", () => {
    const abajo = fantasmaArrastre(300, 9 * 60 + 4, 11 * 60 + 20, COL, 7, 60, 0);
    expect(abajo).toEqual({ diaIdx: 1, inicioMin: 540, finMin: 675 });
    expect(fantasmaArrastre(300, 11 * 60 + 20, 9 * 60 + 4, COL, 7, 60, 0)).toEqual(abajo);
    expect(fantasmaArrastre(300, 600, 605, COL, 7, 60, 0)).toEqual({ diaIdx: 1, inicioMin: 600, finMin: 615 });
  });
  test("no se acota a 00-24 (minutos negativos o más de 1440)", () => {
    expect(fantasmaArrastre(300, 30, -40, COL, 7, 60, 0)).toEqual({ diaIdx: 1, inicioMin: -45, finMin: 30 });
    expect(fantasmaArrastre(300, 1400, 1500, COL, 7, 60, 0)).toEqual({ diaIdx: 1, inicioMin: 1395, finMin: 1500 });
  });
  test("el día es el de la columna donde empezó (el fin no cambia de columna)", () => {
    expect(fantasmaArrastre(56 + 5 * COL + 1, 600, 700, COL, 7, 60, 0)?.diaIdx).toBe(5);
  });
  test("empezar en el gutter no dibuja nada", () => {
    expect(fantasmaArrastre(40, 600, 700, COL, 7, 60, 0)).toBeNull();
  });
});

describe("etiqueta del fantasma (B-1.4)", () => {
  test("HH:mm con el %02d e Int() de Swift", () => {
    expect(etiquetaMinutos(0)).toBe("00:00");
    expect(etiquetaMinutos(615)).toBe("10:15");
    expect(etiquetaMinutos(1440)).toBe("24:00");
    expect(etiquetaMinutos(1500)).toBe("25:00");
    expect(etiquetaMinutos(-15)).toBe("00:-15");
    expect(etiquetaMinutos(-75)).toBe("-1:-15");
  });
});

describe("borrador del fantasma (B-1.5)", () => {
  test("inicio del día + minutos, con el calendario dado", () => {
    const dias = [kit.fecha(2026, 12, 9), kit.fecha(2026, 12, 10)];
    const d = borradorDeFantasma({ diaIdx: 1, inicioMin: 555, finMin: 615 }, dias, PERSONAL);
    expect(d.start.toISOString()).toBe("2026-12-10T14:15:00.000Z");
    expect(d.end.toISOString()).toBe("2026-12-10T15:15:00.000Z");
    expect(d).toMatchObject({ title: "", isAllDay: false, calendarId: PERSONAL });
    expect(borradorDeFantasma({ diaIdx: 0, inicioMin: -45, finMin: 30 }, dias, PERSONAL).start.toISOString()).toBe("2026-12-09T04:15:00.000Z");
  });
});

describe("E y Ctrl+N (B-1.7, B-1.8, A-2.6, duda 5)", () => {
  test("a las 10:30:00 en punto el borrador empieza ya y dura 1 h, en el primario escribible", async () => {
    const app = await appDePrueba();
    const d = borradorAhora(app);
    expect(d?.start.toISOString()).toBe("2026-12-09T15:30:00.000Z");
    expect(d?.end.toISOString()).toBe("2026-12-09T16:30:00.000Z");
    expect(d?.calendarId).toBe(PERSONAL);
  });
  test("10:37:42.250 → 10:45:42.250 (los segundos residuales se quedan)", async () => {
    const app = await appDePrueba();
    fijarReloj(new Date("2026-12-09T15:37:42.250Z"));
    expect(borradorAhora(app)?.start.toISOString()).toBe("2026-12-09T15:45:42.250Z");
    fijarReloj(new Date("2026-12-09T15:30:20Z"));
    expect(borradorAhora(app)?.start.toISOString()).toBe("2026-12-09T15:30:20.000Z");
  });
  test("el calendario guardado manda si sigue escribible; si no, el primario", async () => {
    const app = await appDePrueba();
    await app.preferencias.cambiar({ defaultCalendar: "gimnasio-ficticio@group.calendar.google.com" });
    expect(borradorAhora(app)?.calendarId).toBe("gimnasio-ficticio@group.calendar.google.com");
    const festivos = app.tienda.calendars.find((c) => c.accessRole === "reader");
    await app.preferencias.cambiar({ defaultCalendar: festivos?.id ?? "" });
    expect(borradorAhora(app)?.calendarId).toBe(PERSONAL);
  });
  test("E y Ctrl+N ponen el borrador en cualquier modo; sin calendario escribible se consume y avisa", async () => {
    const app = await appDePrueba();
    activarRejilla(app);
    app.estado.setMode("month");
    expect(app.atajos.manejar(tecla("e"))).toBe(true);
    expect(app.estado.draft?.start.toISOString()).toBe("2026-12-09T15:30:00.000Z");
    app.estado.poner({ draft: null });
    expect(app.atajos.manejar(tecla("n", { ctrl: true }))).toBe(true);
    expect(app.estado.draft?.calendarId).toBe(PERSONAL);
    expect(app.atajos.manejar(tecla("e", { shift: true }))).toBe(false);
    app.estado.poner({ draft: null });
    app.tienda.aplicarSync({ calendars: app.tienda.calendars.map((c) => ({ ...c, accessRole: "reader" })) });
    expect(app.tienda.banner).toBeNull();
    expect(app.atajos.manejar(tecla("e"))).toBe(true);
    expect(app.estado.draft).toBeNull();
    expect(app.tienda.banner).toBe("Ningún calendario de tus cuentas permite crear eventos.");
  });
  test("sin cuentas, E y Ctrl+N dicen cómo conectar Google", async () => {
    const almacen = almacenMemoria({ cache: null });
    almacen.listarCuentas = async () => [];
    const app = await appDePrueba(almacen);
    activarRejilla(app);
    expect(app.atajos.manejar(tecla("n", { ctrl: true }))).toBe(true);
    expect(app.estado.draft).toBeNull();
    expect(app.tienda.banner).toBe("Para crear eventos, conecta tu Google: clic en «Sin cuentas», a la izquierda.");
  });
  test("quitar la rejilla quita E y Ctrl+N", async () => {
    const app = await appDePrueba();
    const quitar = activarRejilla(app);
    quitar();
    expect(app.atajos.ids().some((id) => id.startsWith("crear:"))).toBe(false);
  });
});
