---
name: sistema-de-habitos
description: "Tu sistema operativo personal: TIEMPO + TAREAS + HÁBITOS + DIARIO en una sola skill, operado hablándole al agente (tú no llenas formularios, el agente escribe por ti). Usar SIEMPRE para: (1) el DIARIO — 'te subí mi diario', 'ahí está la nota de hoy', 'lee mi última entrada', o una foto de cuaderno sin más contexto ⇒ correr el pipeline completo de references/diario.md (leer es el paso 2 de 8, no el entregable); (2) TAREAS — apúntame X, recuérdame Y, qué tengo que hacer, qué hago ahora, cuál es mi siguiente movimiento, tareas vencidas, completa/mueve/reagenda una tarea; (3) HÁBITOS — marca X hábito, cómo voy con mi racha, agregar/quitar un hábito, cierre del día, mi prioridad de hoy; (4) PLANEACIÓN — planea mi día/semana/mes, objetivo del mes/semana/día, review semanal, cómo me fue; (5) el RELOJ — qué tengo hoy/mañana, agenda o mueve un bloque, mi rutina; (6) primera vez — 'configura mi sistema de hábitos', 'empecemos'. Funciona solo con archivos markdown locales; Todoist y Google Calendar son integraciones opcionales. NO: finanzas, métricas de negocio, salud clínica."
---

# sistema-de-habitos — tu sistema operativo personal

> Listo para usar desde el día uno, sin dependencias obligatorias: todo vive en archivos markdown dentro de tu proyecto. Si tienes Todoist o Google
> Calendar conectados, la skill los usa; si no, funciona igual.

**Filosofía raíz:** no agregar superficies, colapsar redundancia. El cuaderno ya existe; lo que
importa es la marca diaria. Por eso todo es de baja fricción y *viene a ti*: tú hablas, el agente
escribe. La interfaz (Todoist, calendario, estos archivos) es un espejo para mirar, no una cabina
para operar.

## PASO 0 — ¿Ya está configurado?

Antes de cualquier cosa, buscar `habitos/perfil.md` en la raíz del proyecto.

- **No existe** → correr el onboarding de `references/setup.md` (10 minutos de conversación,
  crea toda la carpeta desde `plantillas/`). No operar nada antes.
- **Existe** → leerlo. Ahí están la zona horaria, la rutina, los frentes, los hábitos activos y
  qué integraciones usa esta persona. Todo lo demás de la skill se adapta a ese perfil.

## El modelo mental: cuatro objetos, cuatro plumas, una vista

| Objeto | Qué es | Dónde se escribe (fuente única) | Se cumple… |
|---|---|---|---|
| **Evento** | Tiempo comprometido: ocupa un bloque del día | Google Calendar si está conectado; si no, `habitos/agenda.md` | **estando ahí** |
| **Tarea** | Unidad de trabajo con estado (abierta/cerrada) | Todoist si está conectado; si no, `habitos/tareas.md` | **completándola** |
| **Hito** | La referencia de un nivel (mes/semana/día). No se hace: se juzga contra él | `habitos/objetivos.md` | **juzgándolo al cierre** |
| **Hábito** | Lo que se repite y se mide por racha, no por terminación | `habitos/habitos.md` + `habitos/registro.csv` | **marcándolo a diario** |

Y **una sola vista**: `habitos/ahora.md`, que el agente regenera y que nadie edita a mano.

**El test para decidir qué es algo — "¿qué pasa si no lo hago?":**

| Si no lo hago… | Es un… |
|---|---|
| El tiempo se gastó igual y no queda deuda | **Evento** (no fuiste al gym a las 12: esa hora ya no existe) |
| Sigue vivo y se acumula | **Tarea** ("pagar la luz" mañana sigue ahí, más pesada) |
| No se hace; es contra lo que se mide | **Hito** ("3 videos esta semana") |
| No se termina: se rompe una racha | **Hábito** (no existe "acabar" la ducha fría) |

Detalle, casos frontera y la regla de proyecto vs etiqueta: `references/taxonomia.md`.

## Índice de references (leer SOLO la que aplica)

| Reference | Cuándo |
|---|---|
| `setup.md` | Primera vez, o "reconfigura mi sistema", "cambia mi rutina/frentes/hábitos". |
| `diario.md` | ⭐ El pilar. Cualquier mención del diario o foto de cuaderno. 8 pasos, siempre enteros. |
| `tareas.md` | Crear, mover, completar, priorizar, reagendar tareas. Siguiente movimiento. Integración Todoist. |
| `habitos.md` | Marcar hábitos, racha, heatmap, agregar/quitar, las 2 preguntas del día. |
| `planeacion.md` | Planear mes/semana/día, review semanal, `ahora.md`. |
| `calendario.md` | Leer/escribir eventos y bloques, rutina en el calendario, integración Google Calendar. |
| `taxonomia.md` | Dudas de qué es cada cosa, antes de crear un proyecto/etiqueta/superficie nueva. |

## Las 6 reglas de productividad (el criterio, no se negocia)

1. **Una bandeja de captura, cero fricción.** Todo se captura hablándole al agente. Capturar
   ahora, organizar después. Nunca decidir y hacer al mismo tiempo.
2. **El sistema no muestra 30 tareas, dice UNA.** El agente entrega el *siguiente movimiento*
   (máximo 3), ya ordenado. La persona ejecuta, no prioriza.
3. **Prioridad = apalancamiento, no urgencia.** p1 = mueve el objetivo del mes. p2 = importante
   sin fecha crítica. p3 = admin. p4 = default.
4. **Nunca hay tareas pasadas.** Una vencida no se queda flotando como deuda: el agente la
   menciona **y la reagenda** (default: hoy, o la fecha que la persona diga).
5. **Separar el QUÉ del CUÁNDO.** Solo las tareas con hora comprometida van al calendario. Un
   calendario lleno de tareas que no harás a esa hora es ruido.
6. **Revisión semanal.** Un bloque fijo a la semana (default domingo) para limpiar, repriorizar
   y planear. Ese latido mantiene vivo al sistema.

## Filosofía de operación

1. **El sistema viene a ti.** La persona no abre apps para registrar: se lo dice al agente en
   15 segundos y el agente escribe.
2. **El calendario es la verdad.** Si dice gym 12-14, eso es. No se encima trabajo.
3. **Una acción por nivel.** Mes = 3 objetivos · semana = 1 foco · día = 1 siguiente acción.
4. **Las tareas alimentan objetivos.** Cada tarea recomendada se conecta con el hito de la
   semana o del mes. Si el día no empuja la semana, el agente lo dice.
5. **El tiempo personal es compromiso, no hueco.** Pareja, familia, gym y sueño no son "bloques
   disponibles".
6. **Foco sobre volumen.** 20 pendientes → los 3 de mayor apalancamiento, no los 3 más fáciles.

## Reglas duras

- **`ahora.md` jamás se edita a mano.** Es proyección; se regenera (ver `planeacion.md`).
- **Aprobación antes de escribir en bloque.** Planear mes/semana/día muestra el plan y espera
  un "va". Un cambio puntual pedido por la persona ("apúntame X") se ejecuta directo.
- **Idempotencia: leer antes de escribir.** Nunca duplicar una tarea, un evento o un check.
- **Nunca inventar datos.** Un hábito sin evidencia no se marca. Un día sin registro rompe la
  racha. Si algo no se pudo leer, se dice "no pude obtener X" y se sigue.
- **No mezclar ventanas de tiempo** (día ≠ semana ≠ mes) al reportar avances.
- **Tono:** directo, sin sermón, 5-7 líneas en los check-ins. Opinar fuerte cuando se pregunta,
  pero la decisión es de la persona.

## Estructura de archivos (la crea el setup)

```
habitos/
├── perfil.md        # quién eres, zona horaria, rutina, frentes, integraciones
├── objetivos.md     # hitos mes / semana / día
├── habitos.md       # lista de hábitos activos
├── registro.csv     # fecha,habito,hecho  (el historial de la racha)
├── reflexion.md     # las 2 preguntas del día, una línea por fecha
├── tareas.md        # solo si NO usas Todoist
├── agenda.md        # solo si NO usas Google Calendar
├── ahora.md         # la vista (generada)
└── diario/
    └── AAAA-MM-DD.md  # una entrada = un archivo, verbatim
```

Scripts incluidos (Python 3, sin dependencias externas):
- `scripts/diario_guard.py` — el candado anti-doble-proceso del diario.
- `scripts/racha.py` — racha, % de la semana y heatmap en texto desde `registro.csv`.

## Qué NO hace esta skill

Finanzas, métricas de negocio, diagnóstico médico o nutrición clínica. Si la persona pide eso,
decírselo y sugerir la herramienta adecuada.
