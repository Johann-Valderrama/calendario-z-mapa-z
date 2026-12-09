# Qué cambió respecto a la idea original

Calendario Z y Mapa Z nacen de dos apps originales para Mac. Esta versión las lleva a Windows y Mac con una sola base
de código, corrige defectos y agrega funciones que el original no tenía.

## En cifras

| | Mapa Z | Calendario Z |
|---|---|---|
| Funciones del original inventariadas, una por una | 435 | 595 |
| Funciones que se comportan igual que el original | 386 | 490 |
| Funciones con una diferencia conocida (por plataforma o a propósito) | 48 | 105 |
| Pruebas automáticas (TypeScript + Rust) | 1.219 | 671 |
| Sistemas | Windows y Mac | Windows y Mac |

Defectos encontrados y corregidos entre las dos apps: 18 grupos. Llegar a esta versión tomó más de 70 horas de
trabajo: inventario del original, conversión a Windows y Mac, corrección de defectos y la versión Z.

## Algunas diferencias con el original

- **Cerrar la ventana de Calendario Z** la manda a la bandeja junto al reloj. Desde ahí se abre o se sale; hay un botón
  "Salir del todo" y un interruptor "Abrir al iniciar sesión".
- **Mapa Z arranca vacío** y reabre el último mapa trabajado. Las plantillas (Mapa de Claridad, Tu negocio, Tu trabajo, Tu camino)
  son archivos que se abren.
- **Un lienzo muy grande se exporta a PNG** a menor escala en vez de fallar.
- **La biblioteca dice "en este equipo"** y no "en este Mac".
- **Las dos apps se conectan:** Mapa Z muestra los eventos del día y las tareas de Calendario Z, y lo abre.
- **Cada app se puede manejar desde un asistente de IA** por MCP y por una API local, con confirmación para borrar.
- **En Windows, Ctrl+S también confirma el texto** que se está editando.
- **Un evento que Google aún no confirma (en gris) se puede eliminar.** En el original no pasaba nada al eliminarlo,
  moverlo o editarlo. Ahora se elimina, y al moverlo o editarlo aparece un aviso de que falta sincronizar.
- **Calendario Z tiene versión de taller** (`--taller` con `--local-dir`): sin cuentas de Google ni de Todoist, los
  eventos y las tareas que se crean, editan, mueven o borran (también por MCP) se guardan solo en el equipo y quedan
  listos al instante.
- **Ctrl+AvPág y Ctrl+RePág pasan al lienzo siguiente o anterior de la misma carpeta**, como las pestañas de un
  navegador, también en modo clase (F5): el lienzo nuevo abre en modo clase sin salir ni volver a pulsar F5.
