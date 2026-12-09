param(
    [string]$Carpeta = (Join-Path $env:USERPROFILE "taller-z"),
    [string]$Ahora = "2026-12-09T10:30:00-05:00",
    [switch]$Reiniciar,
    [switch]$Compilar
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$apps = @{
    "Calendario Z" = Join-Path $raiz "sfcal-windows\app"
    "Mapa Z"       = Join-Path $raiz "sfmap-windows\app"
}
$exe = @{
    "Calendario Z" = Join-Path $apps["Calendario Z"] "src-tauri\target\release\sfcal.exe"
    "Mapa Z"       = Join-Path $apps["Mapa Z"] "src-tauri\target\release\sfmap.exe"
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Falta Node.js. Instálalo desde https://nodejs.org y vuelve a correr este script."
}

foreach ($nombre in $exe.Keys) {
    if (Test-Path $exe[$nombre]) { continue }
    if (-not $Compilar) {
        throw "No encuentro $($exe[$nombre]). Corre el script con -Compilar (tarda varios minutos la primera vez)."
    }
    Write-Host "Compilando $nombre..."
    Push-Location $apps[$nombre]
    try {
        npm ci
        if ($LASTEXITCODE -ne 0) { throw "npm ci falló en $nombre" }
        npm run tauri build -- --no-bundle
        if ($LASTEXITCODE -ne 0) { throw "La compilación de $nombre falló" }
    } finally { Pop-Location }
}

$calendario = Join-Path $Carpeta "calendario"
$biblioteca = Join-Path $Carpeta "mapa"

if ($Reiniciar -and (Test-Path $Carpeta)) {
    Get-Process sfcal, sfmap -ErrorAction SilentlyContinue | Where-Object { $_.Path -in $exe.Values } | Stop-Process
    Remove-Item -Recurse -Force $Carpeta
}

if (-not (Test-Path $calendario)) {
    Write-Host "Creando el calendario de ejemplo en $calendario"
    node (Join-Path $raiz "sfcal-windows\datos-ejemplo\generar-fixture.mjs") $calendario --taller | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el calendario de ejemplo" }
}

if (-not (Test-Path $biblioteca)) {
    New-Item -ItemType Directory -Force $biblioteca | Out-Null
    $plantillas = @(
        "mapa-de-claridad\Mapa-de-Claridad.sfmap",
        "tu-negocio\Tu-negocio.sfmap",
        "tu-negocio-borrador\Tu-negocio-borrador.sfmap",
        "tu-trabajo\Tu-trabajo.sfmap",
        "tu-camino\Tu-camino.sfmap"
    )
    foreach ($p in $plantillas) {
        $archivo = Join-Path $raiz "sfmap-windows\plantillas\$p"
        Write-Host "Cargando plantilla $(Split-Path -Leaf $archivo)"
        $proc = Start-Process -FilePath $exe["Mapa Z"] -ArgumentList @("--local-dir", "`"$biblioteca`"", "--portable-import", "`"$archivo`"") -Wait -PassThru -WindowStyle Hidden
        if ($proc.ExitCode -ne 0) { throw "No se pudo cargar $archivo (salida $($proc.ExitCode))" }
    }
}

Start-Process -FilePath $exe["Calendario Z"] -ArgumentList @("--local-dir", "`"$calendario`"", "--ahora", $Ahora, "--taller")
Start-Process -FilePath $exe["Mapa Z"] -ArgumentList @("--local-dir", "`"$biblioteca`"")

Write-Host ""
Write-Host "Listo. Calendario Z y Mapa Z quedaron abiertos con datos de ejemplo:"
Write-Host "  Calendario: $calendario (hoy = $Ahora, versión de taller: todo se guarda solo en este equipo)"
Write-Host "  Mapas:      $biblioteca (5 plantillas cargadas)"
Write-Host "Tus datos y cuentas reales no se tocan. Para empezar de cero: .\preparar.ps1 -Reiniciar"
