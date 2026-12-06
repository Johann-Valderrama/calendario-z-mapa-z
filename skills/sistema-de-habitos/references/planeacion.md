# Planeación — mes / semana / día + review + la vista `ahora.md`

> Una acción por nivel: **mes = 3 objetivos · semana = 1 foco · día = 1 siguiente acción.**
> El hito del día sirve al de la semana; el de la semana al del mes. Si el día no empuja la
> semana, el agente lo dice.

## `habitos/objetivos.md` — la fuente de los hitos

```markdown
## Mes: Septiembre 2026
**Mes:** (1) Cerrar 2 clientes nuevos · (2) Entrenar 16 veces · (3) Publicar 8 posts

### Semana 21-27
**Foco:** enviar 10 propuestas

#### Viernes 26
- [ ] Enviar propuestas a X, Y, Z
- [x] Gym
* Nota: reunión movida al lunes
```

El agente lo edita directo cuando la persona dice "mi objetivo del mes es X", "marca hecho Y", o
cuando el diario trae el objetivo del día.

## Planear el MES ("planea mi mes")

1. Leer: calendario del mes, tareas pendientes, `objetivos.md` del mes anterior (qué se cumplió),
   racha de hábitos del mes pasado.
2. Proponer **3 objetivos**, uno por eje:
   - **Trabajo / negocio** — lo que mueve la aguja este mes.
   - **Personal / cuerpo** — lo que hace mejor la vida.
   - **Creación / aprendizaje** — lo que se construye o se aprende.
3. Cada objetivo: **medible** (no "crecer", sino "cerrar 2 clientes"), con 2-3 tareas que lo
   alimentan, y **realista para el calendario** (viajes, compromisos).
4. Mostrar el plan y esperar "va":

```
PLAN DEL MES: [Mes Año]
Cómo cerró el mes pasado: [1-2 líneas honestas]

OBJETIVO 1 (Trabajo): ...   Indicador: ... → meta   Tareas clave: ...
OBJETIVO 2 (Personal): ...  Indicador: ...
OBJETIVO 3 (Creación): ...  Entregables: ...

POR SEMANA:
  Sem 1: [foco] · Sem 2: [foco] · Sem 3: [foco] · Sem 4: [foco]
```

5. Con el "va": escribir en `objetivos.md` (y eventos de objetivo en el calendario si hay).

## Planear la SEMANA ("planea mi semana" — idealmente en la revisión semanal)

1. Leer: calendario de la semana, objetivo del mes, tareas pendientes.
2. Proponer **1 foco** (si pasa, la semana fue un éxito) + **top 3 tareas** + desglose por día
   considerando restricciones: días con ejercicio = ventana de trabajo más corta; días con
   reuniones pesadas = trabajo ligero después; el tiempo personal se protege.

```
PLAN SEMANAL: [rango]
Objetivo del mes: ...
Foco de la semana: ...
TOP 3: 1) ... 2) ... 3) ...
Lun: [foco] | compromisos · Mar: ... · ... · Dom: descanso + revisión
```

## Planear el DÍA / siguiente acción ("¿qué hago hoy?", "¿qué hago ahora?")

Solo lectura: no crea eventos. Leer agenda de hoy, foco de la semana, objetivo de hoy, top de
tareas. Entregar:

```
HOY: [día, fecha]
Foco de la semana: ...
Objetivo de hoy: ...
AGENDA: [hora] bloque · [hora] BLOQUE LIBRE → ideal para: ...
SIGUIENTE ACCIÓN: [UNA cosa concreta] · ~Xh · por qué hoy: [conexión con la semana]
```

## REVIEW semanal ("cómo me fue", "review de la semana")

5 líneas + 1 ajuste. Honesto, sin drama:

```
REVIEW: [rango]
Foco: [lo planeado] → Resultado: [lo que pasó]
LOGROS: - ... - ...
HÁBITOS: [días cumplidos N/7 · racha actual · el hábito más flojo]
DIARIO: N/7 noches escritas · adherencia al plan ~X% de bloques
ARRASTRA: - tareas que pasan a la próxima semana
AJUSTE: [UNA cosa concreta que cambia la próxima semana]
```

Luego: limpiar tareas (reagendar vencidas, cerrar lo muerto, revisar Backlog) y planear la
semana siguiente.

## `habitos/ahora.md` — la vista (se regenera, nunca se edita a mano)

Regenerarlo después de cualquier cambio relevante (diario procesado, plan aprobado, review) o
cuando la persona pregunte "¿qué tengo?". Formato:

```markdown
# Ahora — [día, fecha, hora] ([zona horaria])

## Hitos
- **Mes:** ...
- **Semana:** ...
- **Hoy:** - [ ] ... - [ ] ...

## Hoy (agenda)
- `06:30` Trabajo profundo — ...
- `12:00` Gym

## Tareas
🔴 Vencidas (N) — reagendar · 🔵 Hoy · 🟡 Esta semana · ⚪ Próximas
📥 Backlog: N sin fecha

## Hábitos
Racha: N días · Semana: X% · Ayer: ✅ dormir ✅ deep ❌ ejercicio

_Generado [fecha hora] — no editar a mano._
```

**Verificar** después de generarlo que el objetivo de hoy aparezca. Si una fuente falló (ej.
Todoist no respondió), escribir "⚠️ no se pudo leer X" en su sección en vez de dejarla vacía:
un vacío se confunde con "no hay nada".
