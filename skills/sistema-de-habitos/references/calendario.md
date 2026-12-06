# Calendario — el reloj

> El calendario es la verdad del tiempo. Solo entra lo que OCUPA tiempo comprometido (eventos y
> bloques de la rutina). Las tareas viven en su lista; si una necesita hora, se le pone hora a la
> tarea, no se crea un evento aparte (dos objetos para lo mismo = desincronización segura).

## Dos modos, según `perfil.md`

### Modo Google Calendar (si el agente tiene conector/MCP de calendario)

- Usar las herramientas del conector para leer (`list_events`), crear, mover y borrar.
- **Leer antes de escribir:** buscar si ya existe el evento en ese horario antes de crear uno.
- **Bloques recurrentes de la rutina:** para cambiar UN día, editar la instancia de ese día, nunca
  la serie completa. Cambiar la serie solo si la persona dice que la rutina cambió para siempre.
- Si la persona usa varios calendarios (Trabajo, Personal, Rutina), guardar sus IDs en
  `perfil.md` la primera vez para no preguntar de nuevo.
- Mover/borrar un evento con invitados = confirmar antes (le llega notificación a otras personas).

### Modo archivo — `habitos/agenda.md`

```markdown
## Rutina base (se repite)
| Días | Hora | Bloque |
|---|---|---|
| L-V | 06:30-10:30 | Trabajo profundo |
| L-S | 12:00-13:30 | Gym |

## Eventos
- 2026-09-29 10:00-11:00 · Llamada con cliente X
- 2026-10-02 18:00 · Cena cumpleaños mamá

## Cambios de hoy
- 2026-09-26 · Gym movido a 17:00
```

## Verbos conversacionales

| La persona dice | El agente |
|---|---|
| "¿qué tengo hoy/mañana/esta semana?" | leer y resumir: rutina + eventos + cambios del día |
| "agéndame X el jueves a las 5" | evento (confirmar duración si no la dijo; default 1h) |
| "mueve el gym a las 5" | mover la instancia de hoy |
| "cancela X" | borrar el evento (confirmar si tiene invitados) |
| "cambia mi rutina: me despierto a las 5:30" | actualizar la rutina base en `perfil.md` y en el calendario/agenda, en el mismo movimiento |

## Viajes y días raros

- Día de **base** (estás en casa pero con caos): 1 bloque de output de 60-90 min basta.
- Día de **movimiento** (traslados): cero producción, sin culpa. No agendar trabajo profundo.
- Al cambiar de ciudad, actualizar la zona horaria en `perfil.md`.
