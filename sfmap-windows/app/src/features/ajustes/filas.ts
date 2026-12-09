import { teclasPara } from "../plataforma";
export interface FilaAtajo { tecla: string; texto: string; combos?: string[]; propia?: boolean }
export interface GrupoAtajos { titulo: string; filas: FilaAtajo[] }

export function gruposDeAtajos(herramientas: readonly { tecla?: string; nombre: string }[]): GrupoAtajos[] {
  const f = (tecla: string, texto: string, ...combos: string[]): FilaAtajo => ({ tecla: teclasPara(tecla), texto, ...(combos.length ? { combos } : {}) });
  const propia = (tecla: string, texto: string, ...combos: string[]): FilaAtajo => ({ ...f(tecla, texto, ...combos), propia: true });
  return [
    { titulo: "Herramientas", filas: herramientas.filter((h) => h.tecla).map((h) => f(String(h.tecla).toUpperCase(), h.nombre)) },
    { titulo: "Moverse", filas: [
      f("Espacio + arrastrar", "Mover el lienzo", "Space"), f("Botón del medio", "Mover el lienzo"),
      f("Rueda / dos dedos", "Mover el lienzo"), f("Ctrl + rueda", "Acercar y alejar"),
      propia("Ctrl + / Ctrl −", "Acercar y alejar", "Ctrl+=", "Ctrl+-"), f("Mayús + 1", "Encuadrar", "Shift+1"), f("Ctrl + 0", "Volver al 100%", "Ctrl+0"),
    ] },
    { titulo: "Seleccionar", filas: [
      f("Clic", "Elegir"), f("Mayús + clic", "Sumar a la selección"), f("Arrastrar en vacío", "Marquesina"),
      f("Ctrl + A", "Todo", "Ctrl+A"), f("Ctrl + Mayús + A", "El diagrama entero, desde una de sus piezas", "Ctrl+Shift+A"), f("Ctrl + clic", "Abrir el enlace del elemento"),
    ] },
    { titulo: "Goma", filas: [
      f("E", "Coger la goma"), f("Rueda inferior de la tableta", "Tamaño", "]", "["), f("[ y ]", "Tamaño, sin tableta", "[", "]"), f("Alt + barrer", "Quitar de lo marcado"), f("Alcance", "Tinta o Todo, en su panel del rail"),
    ] },
    { titulo: "Editar", filas: [
      f("Doble clic / Intro", "Escribir dentro", "Enter"), f("Supr", "Eliminar", "Delete"),
      f("Ctrl + Z / Ctrl + Mayús + Z", "Deshacer / rehacer", "Ctrl+Z", "Ctrl+Shift+Z"), f("Ctrl + D", "Duplicar", "Ctrl+D"),
      f("Alt + arrastrar", "Duplicar arrastrando"), f("Ctrl + G / Ctrl + Mayús + G", "Agrupar / desagrupar", "Ctrl+G", "Ctrl+Shift+G"),
      f("Ctrl + K", "Recortar imagen · arrastra e Intro", "Ctrl+K"), f("Ctrl + Mayús + L", "Bloquear", "Ctrl+Shift+L"),
      f("Ctrl + [ / Ctrl + ]", "Una capa atrás / adelante", "Ctrl+[", "Ctrl+]"), f("Flechas", "Mover 1 px", "ArrowLeft"),
      f("Mayús + flechas", "Mover 10 px", "Shift+ArrowLeft"), f("Mayús al redimensionar", "Conservar proporción"), f("Mayús al girar", "Escalones de 15°"),
    ] },
    { titulo: "Lienzo", filas: [
      f("Ctrl + N", "Lienzo nuevo", "Ctrl+N"), f("Ctrl + Mayús + N", "Carpeta nueva", "Ctrl+Shift+N"), f("Ctrl + S", "Guardar ahora", "Ctrl+S"),
      f("Ctrl + R", "Recargar", "Ctrl+R"), propia("Ctrl + I", "Importar .sfmap", "Ctrl+I"), f("Ctrl + E", "Exportar PNG", "Ctrl+E"),
      f("T", "Tema claro / oscuro", "T"), propia("Ctrl + Mayús + B", "Abrir la lista de lienzos", "Ctrl+Shift+B"),
      propia("Ctrl + AvPág / Ctrl + RePág", "Lienzo siguiente / anterior de la carpeta, también en modo clase", "Ctrl+PageDown", "Ctrl+PageUp"),
      propia("Ctrl + ,", "Ajustes", "Ctrl+,"), f("Ctrl + /", "Esta hoja", "Ctrl+/"),
    ] },
  ];
}
