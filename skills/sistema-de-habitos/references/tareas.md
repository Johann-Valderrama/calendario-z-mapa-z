# Tareas — una pluma, varios espejos

> La persona no arma listas ni toca botones: le habla al agente y el agente escribe. Hay UNA
> fuente de tareas (Todoist o `habitos/tareas.md`, según `perfil.md`). Nunca las dos a la vez:
> dos fuentes de la misma verdad terminan desincronizadas.

## Estructura: frentes + estado + fecha (tres ejes, ninguno se pisa)

| Eje | Lo dice… | Se mueve… |
|---|---|---|
| **Dónde** (frente) | el proyecto (Trabajo, Proyecto propio, Personal…) | casi nunca |
| **En qué estado** | la sección: Backlog → Por hacer → Haciendo → Hecho | a diario |
| **Cuándo / si es compromiso** | la fecha (sin fecha = idea/semilla) | en la revisión semanal |

**Las ideas también son tareas:** una tarea SIN fecha en su frente cae al Backlog. Una idea en un
archivo aparte que nadie abre no existe.

**Sin etiquetas por default.** Antes de crear una, ver `taxonomia.md`: casi siempre duplica el
proyecto o el estado.

## Verbos conversacionales → qué hace el agente

| La persona dice | El agente |
|---|---|
| "apúntame X" / "recuérdame X" / "tengo que X" | crea tarea en el frente correcto, prioridad según apalancamiento |
| "apúntame esta idea: X" | tarea sin fecha en su frente (Backlog) |
| "¿qué hago ahora?" / "¿qué sigue?" | el **siguiente movimiento**: 1 tarea (máx 3), conectada al hito de la semana |
| "ya hice X" / "completa X" | la cierra |
| "mueve X al jueves" | cambia la fecha |
| "¿qué tengo pendiente?" | vencidas / hoy / esta semana, ordenadas por prioridad, en pocas líneas |

**Regla "nunca hay tareas pasadas":** si al operar se detecta una vencida, se menciona y se
reagenda (default hoy). Si la persona dice que ya no importa, se cierra o se borra con su "sí".

**Prioridades:** p1 = mueve el objetivo del mes · p2 = importante sin fecha crítica · p3 = admin
· p4 = default. El agente las mantiene honestas: si todo es p1, nada es p1.

## Modo archivo — `habitos/tareas.md`

Formato (una sección por frente, checkboxes markdown):

```markdown
## 🧑‍💻 Trabajo
- [ ] Enviar propuesta a cliente X · p1 · 📅 2026-09-30 · Por hacer
- [ ] Idea: automatizar reportes · p4 · Backlog
- [x] Revisar contrato · p2 · ✅ 2026-09-25

## 🏠 Personal
- [ ] Pagar la luz · p2 · 📅 2026-09-27 · Por hacer
```

Reglas: editar con Read/Edit, leer antes de escribir para no duplicar, al completar marcar `[x]`
y agregar `✅ fecha`. En la revisión semanal, mover lo `[x]` de más de 7 días a
`habitos/tareas-archivo.md` para que la lista no crezca sin fin.

## Modo Todoist — API v1

- Base: `https://api.todoist.com/api/v1` · Header: `Authorization: Bearer $TODOIST_TOKEN`.
- **El token se lee de la variable de entorno. Nunca pedirlo en el chat ni escribirlo en archivos
  del repo.**
- Los frentes = proyectos de Todoist. Guardar sus IDs en `perfil.md` la primera vez
  (`GET /projects`).
- Operaciones comunes:

```bash
# Listar tareas activas
curl -s "https://api.todoist.com/api/v1/tasks" -H "Authorization: Bearer $TODOIST_TOKEN"

# Crear
curl -s -X POST "https://api.todoist.com/api/v1/tasks" \
  -H "Authorization: Bearer $TODOIST_TOKEN" -H "Content-Type: application/json" \
  -d '{"content":"Enviar propuesta","project_id":"<id>","priority":4,"due_string":"mañana"}'

# Actualizar (fecha, contenido, prioridad)
curl -s -X POST "https://api.todoist.com/api/v1/tasks/<task_id>" \
  -H "Authorization: Bearer $TODOIST_TOKEN" -H "Content-Type: application/json" \
  -d '{"due_string":"hoy"}'

# Completar
curl -s -X POST "https://api.todoist.com/api/v1/tasks/<task_id>/close" \
  -H "Authorization: Bearer $TODOIST_TOKEN"
```

- **Gotcha de prioridad:** en la API, `priority` va al revés de la app: 4 = p1 … 1 = p4.
  Convertir con `5 - p`.
- Las respuestas de listado pueden venir paginadas (`results` + `next_cursor`): seguir el cursor.
- Si la API falla, decir "no pude leer Todoist" y no inventar la lista.
- Ventaja de Todoist: el widget del teléfono muestra "Hoy" sin abrir nada. El agente escribe, el
  widget es el espejo.
