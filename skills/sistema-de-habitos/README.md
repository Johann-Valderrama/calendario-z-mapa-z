# Sistema de Hábitos — skill para Claude Code

Tu sistema operativo personal: tareas, hábitos, calendario y diario, operado **hablándole a tu
agente**. Tú dices "apúntame X", "marca gym", "¿qué hago ahora?" o le mandas la foto de tu
diario, y el agente escribe todo por ti.

## Instalación (2 minutos)

1. Copia la carpeta `sistema-de-habitos/` a `.claude/skills/` de tu proyecto
   (o a `~/.claude/skills/` para tenerla en todos tus proyectos).
2. Abre Claude Code y escribe: **"configura mi sistema de hábitos"**.
3. Responde las preguntas (10 min). Se crea la carpeta `habitos/` con todo listo.

## Uso diario

- **Mañana:** "¿qué hago hoy?" → te da tu agenda y UNA siguiente acción.
- **Durante el día:** "apúntame...", "ya terminé...", "mueve X al jueves".
- **Noche:** escribe tu diario y mándalo (foto o texto) → lo baja al sistema y marca tus hábitos.
- **Domingo:** "hagamos la review semanal" → cómo te fue + plan de la semana.

## Opcional

- **Todoist:** guarda tu token en la variable de entorno `TODOIST_TOKEN` y dile al agente
  que lo use. Nunca pegues el token en el chat.
- **Google Calendar:** si tienes el conector de Google Calendar activo, el agente lo usa solo.

Sin integraciones funciona igual: todo vive en archivos markdown dentro de `habitos/`.
