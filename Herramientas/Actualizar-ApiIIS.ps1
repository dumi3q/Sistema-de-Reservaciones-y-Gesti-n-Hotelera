<#
.SYNOPSIS
Aplica el paquete corregido de HotelHub en IIS conservando la configuración privada.
.DESCRIPTION
Requiere administrador. Respalda la instalación, detiene solo el pool HotelHubApi,
actualiza los archivos publicados y recupera el respaldo si la comprobación local falla.
#>
[CmdletBinding()]
param([string] $Paquete = '')
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$stateDir = Join-Path $env:LOCALAPPDATA 'HotelHub'
New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
$stateFile = Join-Path $stateDir 'actualizacion-api.json'
$state = @{ correcto = $false; paquete = ''; error = '' }
$appcmd = Join-Path $env:windir 'System32\inetsrv\appcmd.exe'
$stopped = $false
$backup = ''
$target = 'C:\inetpub\HotelHubApi'
try {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Ejecutá PowerShell como administrador.' }
    $packages = Join-Path $repo 'artifacts\publicacion'
    if (-not $Paquete) { $Paquete = (Get-ChildItem -LiteralPath $packages -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName }
    $resolved = (Resolve-Path -LiteralPath $Paquete).Path
    if (-not $resolved.StartsWith($packages + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'El paquete debe estar dentro de artifacts/publicacion.' }
    $source = Join-Path $resolved 'api'
    if (-not (Test-Path -LiteralPath (Join-Path $source 'SistemaHotelero.API.dll'))) { throw 'El paquete no contiene la API.' }
    if ((Resolve-Path -LiteralPath $target).Path -ne $target) { throw 'La carpeta de IIS no coincide con HotelHubApi.' }
    $state.paquete = $resolved
    $backup = Join-Path $stateDir ('RespaldosApi\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Path $backup -Force | Out-Null
    Get-ChildItem -LiteralPath $target -Force | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $backup -Recurse -Force }
    & $appcmd stop apppool /apppool.name:HotelHubApi | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo detener el pool HotelHubApi.' }
    $stopped = $true
    # Las cadenas SQL, JWT, SMTP y claves siguen administradas en sus archivos privados originales.
    Get-ChildItem -LiteralPath $source -Force | Where-Object { $_.Name -notlike 'appsettings*.json' } | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $target -Recurse -Force
    }
    $privateConfig = Join-Path $target 'appsettings.Production.json'
    $settings = Get-Content -LiteralPath $privateConfig -Raw | ConvertFrom-Json
    if (-not $settings.Pagos) { $settings | Add-Member -NotePropertyName Pagos -NotePropertyValue ([pscustomobject]@{}) }
    $settings.Pagos | Add-Member -NotePropertyName SimulacionHabilitada -NotePropertyValue $true -Force
    $settings | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath $privateConfig -Encoding utf8
    & $appcmd start apppool /apppool.name:HotelHubApi | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar el pool HotelHubApi.' }
    $stopped = $false
    $healthy = $false
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        try {
            # curl usa la confianza TLS de Windows sin depender del motor HTTP de PowerShell 5.
            $raw = & "$env:windir\System32\curl.exe" --silent --show-error --fail --max-time 5 'https://localhost:8443/health/live' 2>$null
            if ($LASTEXITCODE -ne 0) { throw ('La comprobación HTTPS terminó con código ' + $LASTEXITCODE) }
            $response = $raw | ConvertFrom-Json
            if ($response.estado -eq 'activo') { $healthy = $true; break }
        } catch { $state.saludError = $_.Exception.Message; Start-Sleep -Seconds 1 }
    }
    if (-not $healthy) { throw 'La API actualizada no respondió correctamente.' }
    $state.correcto = $true
    Write-Host 'API actualizada y simulación académica habilitada. Credenciales privadas conservadas.'
} catch {
    $state.error = $_.Exception.Message
    if ($backup -and (Test-Path -LiteralPath $backup)) {
        & $appcmd stop apppool /apppool.name:HotelHubApi | Out-Null
        Get-ChildItem -LiteralPath $backup -Force | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $target -Recurse -Force }
        & $appcmd start apppool /apppool.name:HotelHubApi | Out-Null
        $stopped = $false
    }
    Write-Error $state.error -ErrorAction Continue
} finally {
    if ($stopped) { & $appcmd start apppool /apppool.name:HotelHubApi | Out-Null }
    $state | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8
}
if (-not $state.correcto) { exit 1 }