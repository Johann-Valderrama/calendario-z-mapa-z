# Material del taller

Todo lo que se usa en el taller con Calendario Z y Mapa Z, y cómo comprobar que funciona antes de empezar.

## Qué hay

| Material | Dónde | Para qué |
|---|---|---|
| Mapa de Claridad | `sfmap-windows/plantillas/mapa-de-claridad/Mapa-de-Claridad.sfmap` | Lienzo principal del taller |
| Tu negocio | `sfmap-windows/plantillas/tu-negocio/` | Pensar un negocio completo en un lienzo |
| Tu negocio, con números y prioridades | `sfmap-windows/plantillas/tu-negocio-borrador/` | Lo mismo, más "Mis números" y "Mis 3 prioridades a 90 días" |
| Tu trabajo | `sfmap-windows/plantillas/tu-trabajo/` | Para quien trabaja en una empresa: su meta, mostrar su trabajo, conversaciones clave y qué aprender |
| Tu camino | `sfmap-windows/plantillas/tu-camino/` | Para estudiantes y aprendices: estudiar, mostrar lo que saben, networking y postular |
| Hoja de mañana de ejemplo | `taller/hoja-manana-ejemplo.png` y `.json` | Foto de una hoja escrita a mano para pasarla a la agenda |
| Calendario de ejemplo | `sfcal-windows/datos-ejemplo/generar-fixture.mjs` | Un calendario con datos falsos para practicar sin cuentas reales |
| Sistema de hábitos | `skills/sistema-de-habitos/` | Skill para Claude Code: tareas, hábitos, calendario y diario |

Las plantillas se abren desde Mapa Z con el engrane y **Importar .sfmap…**. Funcionan sin cuentas.

## Preparar todo con un comando

El script crea el calendario de ejemplo, carga las 5 plantillas en una biblioteca de Mapa Z aparte y abre las dos
apps con esos datos. No toca tus datos ni tus cuentas reales: todo queda en `taller-z` dentro de tu carpeta de usuario.

Windows (PowerShell, desde la carpeta del repo):

```powershell
powershell -ExecutionPolicy Bypass -File .\taller\preparar.ps1 -Compilar
```

`-Compilar` compila las apps si todavía no existen (la primera vez tarda varios minutos). Después basta
`.\taller\preparar.ps1`. Para volver a los datos de ejemplo originales: `.\taller\preparar.ps1 -Reiniciar`.

Mac (Terminal, desde la carpeta del repo):

```bash
./taller/preparar.sh
```

Usa las apps instaladas en Aplicaciones; si no están, busca las compiladas en el repo. `./taller/preparar.sh --reiniciar`
vuelve a los datos de ejemplo originales.

Con datos de ejemplo, el widget de calendario de Mapa Z dice "sin dato": los eventos del día los lee de Google con las
cuentas reales conectadas en Calendario Z. Para mostrar las dos apps juntas hay que conectar una cuenta real.

## Calendario de ejemplo, a mano

Crea una carpeta con eventos y tareas inventados (semana del 7 al 13 de diciembre de 2026):

```powershell
node C:\kz\sfcal-windows\datos-ejemplo\generar-fixture.mjs C:\kz-ejemplo\calendario
```

Abre Calendario Z sobre esa carpeta, con el reloj fijo en el 9 de diciembre a las 10:30 a. m.:

```powershell
sfcal.exe --local-dir C:\kz-ejemplo\calendario --ahora 2026-12-09T10:30:00-05:00
```

Desde el código, en `C:\kz\sfcal-windows\app`:

```powershell
npm run tauri dev -- -- --local-dir C:\kz-ejemplo\calendario --ahora 2026-12-09T10:30:00-05:00
```

`--local-dir` hace que la app use solo esa carpeta: no toca tus datos ni tus cuentas reales. Para empezar de cero,
borra la carpeta y vuelve a generarla. Con `--semilla <número>` se genera otra variante.

Para la versión de taller, genera con `--taller` y abre la app con `--taller` (solo funciona junto a `--local-dir`):

```powershell
node C:\kz\sfcal-windows\datos-ejemplo\generar-fixture.mjs C:\kz-ejemplo\calendario --taller
sfcal.exe --local-dir C:\kz-ejemplo\calendario --ahora 2026-12-09T10:30:00-05:00 --taller
```

Las tareas que se creen quedan en `taller-tareas.json` dentro de esa carpeta.

## Hoja de mañana de ejemplo

`hoja-manana-ejemplo.png` es una hoja escrita a mano con tres compromisos con hora y duración, un bloque de foco y una
cosa que se suelta. `hoja-manana-ejemplo.json` dice lo que contiene la hoja, para comparar lo que lea el asistente.

El ejercicio: el asistente de IA lee la foto, propone los eventos y, cuando la persona los aprueba, los crea en
Calendario Z por MCP. El script de arriba abre Calendario Z en **versión de taller** (`--taller`): sin cuentas de
Google ni de Todoist, crear, editar, mover y borrar eventos y tareas se guarda solo en la carpeta del taller y queda
listo al instante. Los datos de ejemplo no traen nada a la hora de la "Cita con el dentista" de la hoja.

Con cuentas reales, para no tocar un calendario real, crea en Google un calendario llamado **"Calendario Z
pruebas"** y arranca la app con la variable `SFCAL_SOLO_PRUEBAS=1`: así la app solo escribe en ese calendario y en
tareas que empiezan por `[sfcal-prueba]`.

## Comprobación antes del taller

En el equipo donde se va a presentar, con la versión que se va a usar:

1. **Foto al mapa:** pegar una foto en un mapa de Mapa Z y que quede en el lienzo.
2. **El asistente maneja el mapa:** con Mapa Z conectado por MCP, pedirle al asistente que cree, mueva y edite
   elementos de un mapa.
3. **Foto de la hoja a la agenda:** pasarle `hoja-manana-ejemplo.png` al asistente; propone los eventos, se aprueban y
   aparecen en Calendario Z en "Calendario Z pruebas".
4. **Mapa de Claridad:** abrir `Mapa-de-Claridad.sfmap` y editar un texto.
5. **Calendario Z con Google y Todoist:** conectar las cuentas del equipo de presentación y ver eventos y tareas.
6. **Las dos apps juntas:** el widget de calendario de Mapa Z muestra los eventos del día, y desde el mapa se abre
   Calendario Z.
7. **Plantillas:** abrir "Tu negocio", "Tu negocio, con números y prioridades", "Tu trabajo" y "Tu camino".

Si algo falla con las cuentas reales, el calendario de ejemplo de arriba permite seguir con la demostración.
