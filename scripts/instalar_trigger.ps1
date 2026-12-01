# ==============================================================================
# FASE 4: INSTALADOR DE TRIGGERS HORARIOS EN WINDOWS TASK SCHEDULER
# Registra la ejecución automática del Bot RPA de Átix a las 09:00, 13:00 y 18:00
# de Lunes a Sábado según HORARIOS_TRIGGER en .env
# ==============================================================================

$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$RpaBotDir   = Join-Path $ProjectRoot "rpa-bot"
$EnvFile     = Join-Path $ProjectRoot ".env"

# Leer HORARIOS_TRIGGER desde .env si existe
$HorariosRaw = "09:00,13:00,18:00"
if (Test-Path $EnvFile) {
    $envLines = Get-Content $EnvFile
    foreach ($line in $envLines) {
        if ($line -match "^HORARIOS_TRIGGER=(.+)$") {
            $HorariosRaw = $Matches[1].Trim()
        }
    }
}

$Horarios = $HorariosRaw -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" }
$NodePath = (Get-Command node).Source

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Configurando Triggers RPA Átix en Programador de Tareas" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Carpeta del Bot : $RpaBotDir"
Write-Host "Ejecutable Node : $NodePath"
Write-Host "Horarios (L-S)  : $($Horarios -join ', ')"
Write-Host ""

foreach ($hora in $Horarios) {
    $SafeTime = $hora -replace ":", ""
    $TaskName = "Fonbienes_Atix_RPA_$SafeTime"

    $Action = New-ScheduledTaskAction `
        -Execute $NodePath `
        -Argument "src/index.js" `
        -WorkingDirectory $RpaBotDir

    $Trigger = New-ScheduledTaskTrigger `
        -Weekly `
        -DaysOfWeek Monday, Tuesday, Wednesday, Thursday, Friday, Saturday `
        -At $hora

    $Settings = New-ScheduledTaskSettingsSet `
        -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries `
        -StartWhenAvailable `
        -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

    Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $Action `
        -Trigger $Trigger `
        -Settings $Settings `
        -Description "Extracción automática RPA Átix (Listado de Prospectos) hacia Google Sheets - Horario $hora" `
        -Force | Out-Null

    Write-Host "[OK] Tarea programada registrada: $TaskName (Lunes a Sábado a las $hora)" -ForegroundColor Green
}

Write-Host ""
Write-Host "¡Todos los triggers horarios fueron instalados correctamente!" -ForegroundColor Green
Write-Host "Para verificarlos en Windows, abre 'Programador de tareas' (taskschd.msc)." -ForegroundColor Yellow
