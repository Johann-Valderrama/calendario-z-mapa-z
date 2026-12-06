# Hábitos — el registro del carácter

> Un hábito no se termina: se sostiene. Se mide por racha, no por completarlo. Pocos hábitos
> bien registrados valen más que veinte a medias: bajo friction = durable.

## Archivos

- `habitos/habitos.md` — la tabla de hábitos activos (la fuente de verdad de QUÉ se mide):

```markdown
| clave | nombre | sección | emoji | activo |
|---|---|---|---|---|
| dormir | Dormir 22:00-06:00 | ancla | 😴 | sí |
| ejercicio | Entrenamiento | cuerpo | 🏋️ | sí |
| deep | Trabajo profundo 4h | mente | 🧠 | sí |
| objetivo | Cumplí el objetivo del día | ancla | 🎯 | sí |
```

- `habitos/registro.csv` — el historial (una fila por fecha+hábito, upsert):

```
fecha,habito,hecho
2026-09-25,dormir,1
2026-09-25,ejercicio,0
```

- `habitos/reflexion.md` — las 2 preguntas del día, una sección por fecha.

## Verbos conversacionales

| La persona dice | El agente |
|---|---|
| "marca ejercicio y deep work" | upsert en `registro.csv` con `hecho=1` para hoy (reemplaza la fila si ya existe, no duplica) |
| "hoy no entrené" | upsert `hecho=0` |
| "¿cómo voy con mi racha?" | correr `scripts/racha.py` y resumir en 3-4 líneas |
| "agrega el hábito X" / "quita Y" | editar `habitos.md` (quitar = `activo: no`, nunca borrar la historia) |
| "mi prioridad de hoy es X" | escribir en `reflexion.md` bajo la fecha de hoy |
| "cierre del día" | hacer la pregunta de la noche, registrar respuesta y los hábitos que la persona confirme |

**Nunca marcar un hábito sin evidencia** (lo dijo la persona o lo narra el diario). Un día sin
registro rompe la racha: no se rellena hacia atrás.

## La racha y el heatmap

```bash
python3 <ruta-de-la-skill>/scripts/racha.py habitos/registro.csv          # resumen + heatmap 8 semanas
python3 <ruta-de-la-skill>/scripts/racha.py habitos/registro.csv --dias 140
```

Definición de **día cumplido**: ≥60% de los hábitos activos hechos. **Racha** = días
consecutivos cumplidos hasta ayer (hoy cuenta si ya está cumplido).

## Las 2 preguntas (Benjamin Franklin)

- **Mañana:** *¿Qué bien voy a hacer hoy?* + la prioridad del día.
- **Noche:** *¿Avancé en mi cosa, o me escondí en algo que se sentía productivo?*

Formato en `reflexion.md`:

```markdown
## 2026-09-26
- **Prioridad:** terminar la propuesta del cliente X
- **AM:** ...
- **PM:** ...
```

## Cuando un hábito lleva semanas fallando

La respuesta casi nunca es "más disciplina": es **entorno**. Preguntar qué fricción hay y qué se
puede instalar UNA vez para que deje de cobrar voluntad (el teléfono fuera del cuarto, la ropa
del gym lista la noche anterior, bloquear apps en el horario de trabajo profundo). Si el hábito
no importa de verdad, quitarlo: menos hábitos, mejor registrados.
