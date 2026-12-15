<#
.SYNOPSIS
Instala el acceso fijo de HotelHub como servicio automático de Windows.
.DESCRIPTION
Requiere una terminal elevada. Reutiliza una configuración privada ya validada;
no muestra el token ni lo guarda dentro del repositorio.
#>
[CmdletBinding()]
param(
    [string] $ConfiguracionPrivada = 'C:\Users\evans\Documents\Codex\HotelHub-local\ngrok-fijo.yml'
)
$ErrorActionPreference = 'Stop'
$stateFolder = Join-Path $env:LOCALAPPDATA 'HotelHub'
New-Item -ItemType Directory -Path $stateFolder -Force | Out-Null
$stateFile = Join-Path $stateFolder 'instalacion-ngrok.json'
$state = @{ completado = $false; dominio = 'hydrant-atonable-broiling.ngrok-free.dev'; error = '' }
try {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Abrí PowerShell como administrador para instalar el servicio.'
    }
    if (-not (Test-Path -LiteralPath $ConfiguracionPrivada)) { throw 'Falta la configuración privada preparada.' }
    $privateConfig = Get-Content -LiteralPath $ConfiguracionPrivada -Raw | ConvertFrom-Json
    if ($privateConfig.endpoints.Count -ne 1 -or
        $privateConfig.endpoints[0].url -ne 'https://hydrant-atonable-broiling.ngrok-free.dev' -or
        $privateConfig.endpoints[0].upstream.url -ne 'https://localhost:8443' -or
        [string]::IsNullOrWhiteSpace($privateConfig.agent.authtoken)) { throw 'La configuración privada no corresponde a HotelHub.' }
    $serviceFolder = Join-Path $env:ProgramData 'HotelHub\ngrok'
    New-Item -ItemType Directory -Path $serviceFolder -Force | Out-Null
    # Solo SYSTEM y administradores pueden leer la credencial del servicio.
    & icacls.exe $serviceFolder /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudieron restringir los permisos de la carpeta privada.' }
    $binary = Join-Path $serviceFolder 'ngrok.exe'
    $configPath = Join-Path $serviceFolder 'ngrok.yml'
    if (-not (Test-Path -LiteralPath $binary)) {
        $package = Get-AppxPackage -Name 'ngrok.ngrok'
        if (-not $package) { throw 'No se encontró la instalación ngrok de Microsoft Store.' }
        $source = Join-Path $package.InstallLocation 'ngrok.exe'
        Copy-Item -LiteralPath $source -Destination $binary
    }
    if (Get-Service -Name ngrok -ErrorAction SilentlyContinue) {
        $existingService = Get-CimInstance Win32_Service -Filter "Name='ngrok'"
        if (-not $existingService.PathName.Contains($binary)) { throw 'Hay otro servicio ngrok; no se reemplazó.' }
        Stop-Service ngrok -Force
    }
    Copy-Item -LiteralPath $ConfiguracionPrivada -Destination $configPath -Force
    & $binary config check --config $configPath | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Ngrok rechazó la configuración del servicio.' }
    # Se detiene únicamente el agente temporal creado para verificar esta configuración.
    Get-CimInstance Win32_Process -Filter "Name='ngrok.exe'" | Where-Object {
        $_.CommandLine -like '*ngrok-fijo.yml*'
    } | ForEach-Object { Stop-Process -Id $_.ProcessId }
    if (-not (Get-Service -Name ngrok -ErrorAction SilentlyContinue)) {
        & $binary service install --config $configPath
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo registrar el servicio ngrok.' }
    }
    Set-Service -Name ngrok -StartupType Automatic
    Set-Service -Name W3SVC -StartupType Automatic
    Set-Service -Name 'MSSQL$SQLEXPRESS01' -StartupType Automatic
    Start-Service -Name W3SVC
    Start-Service -Name 'MSSQL$SQLEXPRESS01'
    $appcmd = Join-Path $env:windir 'System32\inetsrv\appcmd.exe'
    & $appcmd set apppool /apppool.name:HotelHubApi /startMode:AlwaysRunning /processModel.idleTimeout:00:00:00 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo configurar el pool HotelHubApi.' }
    & $appcmd set site /site.name:HotelHubApi /serverAutoStart:true | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo configurar el inicio del sitio HotelHubApi.' }
    & sc.exe failure ngrok reset= 86400 actions= restart/10000/restart/30000/restart/60000 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo configurar recuperación del servicio.' }
    Start-Service ngrok
    $state.completado = $true
    Write-Host 'Servicio ngrok instalado e iniciado. IIS y SQL configurados con inicio automático.'
} catch {
    $state.error = $_.Exception.Message
    Write-Error $state.error -ErrorAction Continue
} finally {
    $state | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8
}
if (-not $state.completado) { exit 1 }