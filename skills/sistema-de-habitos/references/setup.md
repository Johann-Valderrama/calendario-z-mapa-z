# Setup — el onboarding de la primera vez

> Se corre UNA vez (o cuando la persona diga "reconfigura mi sistema"). Es una conversación, no un
> formulario: hacer las preguntas de a una o dos, en lenguaje natural, y proponer defaults
> razonables para que la persona solo diga "sí" o ajuste.

## Las preguntas (en este orden)

1. **Nombre y zona horaria.** "¿Cómo te llamo y en qué ciudad vives?" → derivar la zona horaria
   (ej. Ciudad de México → `America/Mexico_City`). Confirmarla.
2. **La rutina base.** "¿A qué hora te despiertas y a qué hora te duermes? ¿Cuál es tu mejor
   bloque de trabajo profundo?" Proponer una rutina de ejemplo (abajo) y ajustarla.
3. **Los frentes (máximo 3-4).** "¿En qué 3 frentes se va tu semana?" Ej: Trabajo · Proyecto
   propio · Personal. Van a ser los proyectos de las tareas. Menos es mejor.
4. **Los hábitos (máximo 5-8 al empezar).** "¿Qué hábitos quieres sostener?" Si la persona trae
   15, ayudarle a elegir los de mayor impacto: dormir a hora fija, ejercicio y trabajo profundo
   casi siempre están. Cada hábito lleva: clave corta, nombre, sección (ancla / cuerpo / mente /
   nutrición) y emoji.
5. **Objetivo del mes.** "Si este mes solo lograras una cosa, ¿cuál sería?" + hasta 2 más.
   Deben ser medibles.
6. **Diario.** "¿Escribes diario? ¿A mano (mandas foto) o escrito?" Si no escribe, proponer
   5 minutos antes de dormir con 3 preguntas: qué hice vs qué planeé, cómo me sentí, qué hago
   mañana.
7. **Integraciones (opcionales).**
   - **Todoist:** "¿Usas Todoist?" Si sí → pedirle que guarde su token como variable de entorno
     `TODOIST_TOKEN` (en su `.env` o su shell). **Nunca pedir que pegue el token en el chat.**
     Si no → las tareas viven en `habitos/tareas.md`.
   - **Google Calendar:** si el agente tiene un conector/MCP de Google Calendar disponible,
     usarlo. Si no → los eventos viven en `habitos/agenda.md`.
   - **Revisión semanal:** día y hora (default domingo 09:00).

## Qué se crea

Copiar `plantillas/` a `habitos/` en la raíz del proyecto y llenarlas con las respuestas:

- `perfil.md` ← todo lo anterior.
- `objetivos.md` ← el mes y la semana actual.
- `habitos.md` ← la tabla de hábitos.
- `registro.csv` ← solo el header `fecha,habito,hecho`.
- `reflexion.md` ← vacío con header.
- `tareas.md` / `agenda.md` ← solo si no hay integración.
- `diario/` ← carpeta vacía (+ `.ignoradas` vacío).
- `ahora.md` ← generarlo al final (ver `planeacion.md`).

Si hay Google Calendar conectado, **proponer** (no crear sin "va") los bloques recurrentes de la
rutina como eventos.

## Cierre del setup

Mostrar `ahora.md` y decir en 3 líneas cómo se usa:
- "Dime lo que tengas que hacer y yo lo apunto."
- "Cada mañana pregúntame '¿qué hago ahora?'."
- "Cada noche escribe tu diario y mándamelo (foto o texto); yo lo bajo al sistema."

## Rutina de ejemplo (para proponer, no imponer)

| Hora | Bloque |
|---|---|
| 06:00 | Despertar: agua, luz solar, movimiento |
| 06:30-10:30 | Trabajo profundo (lo más difícil del día, sin teléfono) |
| 10:30 | Desayuno + pendientes cortos |
| 12:00-13:30 | Ejercicio |
| 14:00 | Comida |
| 15:00-18:00 | Trabajo de ejecución / reuniones |
| 18:00-21:00 | Tiempo personal |
| 21:00 | Diario + cierre del día |
| 22:00 | Dormir |

Principio: **mañana = trabajo de criterio (lo difícil); tarde = trabajo de ejecución (reps).**
