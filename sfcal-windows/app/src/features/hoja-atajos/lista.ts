
import { etiquetaTecla, type Plataforma } from "../app";
import { NOMBRE_APP } from "../marca";

export type Tecla = readonly string[];

export interface FilaAtajo {
  teclas: readonly Tecla[];
  texto: string;
  ids: readonly string[];
}

export interface GrupoAtajos {
  titulo: string;
  filas: readonly FilaAtajo[];
}

const f = (teclas: readonly Tecla[], texto: string, ids: readonly string[] = []): FilaAtajo => ({ teclas, texto, ids });

const VISTAS: GrupoAtajos = {
  titulo: "Vistas",
  filas: [
    f([["1"]], "Año", ["modo:year"]),
    f([["2"]], "Mes", ["modo:month"]),
    f([["3"], ["W"]], "Semana", ["modo:week"]),
    f([["4"]], "4 días", ["modo:fourDay"]),
    f([["5"], ["D"]], "Día", ["modo:day"]),
    f([["6"]], "Agenda", ["modo:agenda"]),
    f([["Y"]], "Tareas", ["modo:tasks"]),
    f([["K"]], "Flujo (tablero de tareas)", ["modo:kanban"]),
    f([["La misma tecla"]], "Vuelve a la vista anterior"),
  ],
};

const NAVEGACION: GrupoAtajos = {
  titulo: "Navegación",
  filas: [
    f([["←"]], "Periodo anterior", ["cromo:anterior"]),
    f([["→"]], "Periodo siguiente", ["cromo:siguiente"]),
    f([["H"]], "Ir a hoy", ["cromo:hoy"]),
    f([["Ctrl", "+"], ["Ctrl", "="]], "Acercar (Día, 4 días y Semana)", ["cromo:zoom-mas"]),
    f([["Ctrl", "-"]], "Alejar", ["cromo:zoom-menos"]),
    f([["Ctrl", "0"]], "Zoom original", ["cromo:zoom-reset"]),
    f([["Rueda inclinada"]], "Avanzar o retroceder el periodo"),
  ],
};

const CREAR: GrupoAtajos = {
  titulo: "Crear y editar",
  filas: [
    f([["E"], ["Ctrl", "N"]], "Nuevo evento", ["crear:e", "crear:ctrl-n"]),
    f([["R"]], "Nueva tarea de Todoist", ["tarea:nueva"]),
    f([["Doble clic"]], "En un hueco de la rejilla: nuevo evento"),
    f([["Arrastrar"]], "En un hueco: evento con ese horario"),
    f([["Arrastrar"]], "Sobre un evento: moverlo (cada 15 min)"),
    f([["Arrastrar borde"]], "Cambiar la hora de fin de un evento"),
    f([["Retroceso"]], "Eliminar el evento seleccionado", ["borrar:retroceso"]),
    f([["Enter"]], "Guardar en el editor", ["editor:enter", "tarea:enter"]),
    f([["Esc"]], "Cancelar y cerrar; quita la selección", ["cromo:escape", "editor:escape", "tarea:escape"]),
  ],
};

const VENTANA: GrupoAtajos = {
  titulo: "Ventana y apariencia",
  filas: [
    f([["T"], ["Ctrl", "Shift", "T"]], "Cambiar entre tema claro y oscuro", ["cromo:tema"]),
    f([["Ctrl", "Shift", "B"]], "Mostrar u ocultar los calendarios", ["cromo:lateral"]),
    f([["Ctrl", "M"]], "Minimizar", ["cromo:minimizar"]),
    f([["Ctrl", "Q"]], `Salir de ${NOMBRE_APP}`, ["cromo:salir"]),
    f([["Doble clic"]], "Maximizar o restaurar (en el encabezado)"),
    f([["Ctrl", "/"]], "Esta hoja de atajos", ["hoja-atajos:alternar"]),
  ],
};

export const COLUMNAS: readonly (readonly GrupoAtajos[])[] = [
  [VISTAS, NAVEGACION],
  [CREAR, VENTANA],
];

export const GRUPOS: readonly GrupoAtajos[] = COLUMNAS.flat();

export function columnasPara(p: Plataforma): readonly (readonly GrupoAtajos[])[] {
  if (p !== "mac") return COLUMNAS;
  const fila = (x: FilaAtajo): FilaAtajo => ({
    ...x,
    teclas: x.teclas.map((t) => t.map((k) => etiquetaTecla(k, p))),
    texto: x.texto.replace("Maximizar o restaurar", "Ampliar o restaurar"),
  });
  return COLUMNAS.map((c) => c.map((g) => ({ ...g, filas: g.filas.map(fila) })));
}

export function idsListados(): string[] {
  return GRUPOS.flatMap((g) => g.filas.flatMap((fila) => fila.ids));
}

export function textoDeTeclas(fila: FilaAtajo, p: Plataforma = "windows"): string {
  const junta = p === "mac" ? "" : "+";
  return fila.teclas.map((t) => t.map((k) => etiquetaTecla(k, p)).join(junta)).join(" o ");
}
