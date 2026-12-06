# El diario — protocolo de PROCESAMIENTO (el pilar)

> El diario es el **sensor** del sistema: de ahí salen el objetivo del día, los ajustes del
> horario, las tareas nuevas y la evidencia de los hábitos. Llega todos los días y **no se lee,
> se procesa**. Transcribir y comentar es media entrega: el día queda sin objetivo, las vencidas
> flotando y el papel sin bajar al sistema.

## El trigger — con esto basta

Cualquiera de estas dispara el pipeline COMPLETO, sin preguntar qué hacer:

- "te subí mi diario" · "ahí está la nota de hoy" · "nueva entrada" · "ya te la pasé"
- "lee mi última entrada" · "léelo" — **"leer" es el paso 2 de 8, no el entregable**
- una foto de cuaderno sin texto
- "está en descargas" / no dice dónde → buscar solo las imágenes más recientes
  (`ls -t ~/Downloads/*.{HEIC,heic,jpg,jpeg,png} 2>/dev/null | head`) o el path que llegó al chat
- texto pegado directo en el chat (diario escrito, no a mano)

Si el tiempo aprieta, se corren los 8 pasos igual; lo que se recorta es la conversación del
paso 8, nunca los writes.

## PASO 0 — el candado anti-doble-proceso

Antes de escribir NADA:

```bash
python3 <ruta-de-la-skill>/scripts/diario_guard.py                 # autodetecta Descargas (36h)
python3 <ruta-de-la-skill>/scripts/diario_guard.py foto1.jpg ...   # explícito
```

La huella es el **md5 del archivo**, estampado en el header de la transcripción. El nombre y la
fecha mienten (AirDrop renombra, el chat re-guarda); el md5 no.

| Veredicto | Qué hacer |
|---|---|
| `NUEVA` | correr los 8 pasos |
| `YA_PROCESADA` | **cero writes.** Responder con lo que ya quedó y conversar |
| `PARCIAL` | procesar SOLO las fotos nuevas → agregar al archivo de esa noche |
| `IGNORADA` | no es entrada (hoja vieja, captura). Registrar en `habitos/diario/.ignoradas` como `<md5> <motivo>` |
| `SIN_FOTOS` | preguntar dónde está, no adivinar |

Para diario en texto (sin foto) el candado es: ¿ya existe `habitos/diario/AAAA-MM-DD.md` con ese
contenido? Si sí, no reescribir.

## Los 8 pasos

```
llega → leer con zoom → verbatim a habitos/diario/ → extraer lo agendable
  → objetivos + calendario + tareas → cerrar el lazo (plan vs real + hábitos)
  → regenerar ahora.md y verificar → confirmar en 1 línea → conversar
```

1. **Llega.** Foto (Descargas, chat) o texto.
2. **Leer con zoom, nunca adivinar.** En macOS: HEIC→JPG con `sips -s format jpeg in.HEIC --out
   /tmp/x.jpg`, rotar con `sips -r 90`, recortar por mitades si la letra es chica. Palabra dudosa
   = `[?]` · tachón = `~~[tachado]~~`. Si una palabra CLAVE (fecha, hora, monto, nombre) queda
   ilegible, preguntar. Jamás inventarla.
3. **Una entrada = un archivo:** `habitos/diario/AAAA-MM-DD.md`, fecha = **la noche en que se
   escribió**, no la mañana de la foto. VERBATIM estricto: sin resumir, sin corregir ortografía,
   sin "limpiar". Header de 2 líneas: fecha escrita + fuente (nombre de cada foto + su
   `md5:xxxxxxxxxx`). El verbatim vive solo ahí.
4. **Extraer lo agendable** (cuatro destinos):
   - **Objetivo del día** → bloque `#### <Día> NN` en `habitos/objetivos.md` (y evento de día
     completo si hay calendario conectado).
   - **Horario del día** → mover los bloques existentes en vez de crear duplicados encima.
   - **Contexto para un bloque** (qué grabar, qué escribir, foco de la tarde) → nota/descripción
     del bloque de hoy. Si el diario no dice nada de un bloque, no tocarlo.
   - **Tareas, compras, pendientes** → tareas en su frente (`tareas.md`). Si ya existe una
     parecida (aunque esté vencida) → actualizar/reagendar, no duplicar.
5. **Cerrar el lazo.** Comparar lo que el plan decía para ese día con lo que el diario narra: qué
   bloque pasó, cuál se movió, cuál murió. Con esa evidencia, marcar en `registro.csv` SOLO los
   hábitos que el diario evidencia o que la persona confirmó. **Un check sin evidencia no existe.**
6. **Regenerar `ahora.md`** (ver `planeacion.md`) y **verificar** que el objetivo de hoy aparezca.
   Un write sin verificación es un sensor sin lectura.
7. **Confirmar en UNA línea:** qué se transcribió, qué se movió, qué cayó a tareas y la adherencia
   de la noche (N/M bloques cumplidos). + **Chequeo de continuidad:** si falta la noche anterior
   en `habitos/diario/` (o la entrada empieza a media frase), decirlo. Un hueco silencioso en un
   sensor diario es información perdida.
8. **Conversar.** El diario casi siempre trae reflexión además de logística. Responder a ESO
   también: es la voz de la persona de anoche, no un formulario.

## Reglas duras

- **Entradas pasadas jamás se editan** (solo corregir la transcripción contra la foto si la
  persona lo pide).
- **El diario es log crudo, no memoria curada.** Si algo merece guardarse como decisión durable,
  se propone; nunca se asciende solo.
- **Las fotos no se commitean** a git (pesan; el verbatim ES el registro).
- **Cero fricción:** la persona manda las fotos como salgan. El agente rota, recorta y ajusta.
- **No automatizar la captura** (watchers, OCR en cron) salvo que la persona lo pida: el gesto de
  mandar el diario es parte del ritual.
