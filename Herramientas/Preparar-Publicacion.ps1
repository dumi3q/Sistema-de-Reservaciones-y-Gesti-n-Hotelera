<#
.SYNOPSIS
Compila paquetes locales para IIS, Firebase Hosting y, opcionalmente, Android.
.DESCRIPTION
No publica ni modifica IIS. La URL pública se escribe solo en los archivos compilados.
Los secretos del servidor se configuran aparte; nunca se copian desde user-secrets.
#>
[CmdletBinding()]
param(
    [string] $ApiUrl = '',
    [string] $FirebaseProjectId = '',
    [switch] $GenerarApk
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$package = Join-Path $repo ('artifacts/publicacion/' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
if ($ApiUrl) {
    $uri = $null
    if (-not [uri]::TryCreate($ApiUrl, [UriKind]::Absolute, [ref]$uri) -or
        $uri.Scheme -ne 'https' -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or
        $uri.AbsolutePath.TrimEnd('/') -ne '/api') {
        throw 'ApiUrl debe ser HTTPS, terminar en /api y no contener credenciales o parámetros.'
    }
    $ApiUrl = $uri.GetLeftPart([UriPartial]::Authority) + '/api'
}
if ($FirebaseProjectId -and $FirebaseProjectId -notmatch '^[a-z][a-z0-9-]{4,28}[a-z0-9]$') {
    throw 'Revisá el ID del proyecto Firebase.'
}
if ($GenerarApk -and -not $ApiUrl) {
    throw 'Para generar un APK conectado, primero indicá la URL HTTPS accesible desde el teléfono.'
}

# Ejecuta cada compilador y detiene la preparación si ese paso falla.
function Invoke-Paso {
    param([string] $Nombre, [scriptblock] $Accion)
    Write-Host $Nombre
    & $Accion
    if ($LASTEXITCODE -ne 0) { throw "$Nombre terminó con código $LASTEXITCODE." }
}

New-Item -ItemType Directory -Path $package -Force | Out-Null
Push-Location $repo
try {
    $apiOut = Join-Path $package 'api'
    Invoke-Paso 'Compilando API para IIS' {
        dotnet publish SistemaHotelero.API/SistemaHotelero.API.csproj --configuration Release --no-restore --output $apiOut -p:UseAppHost=false
    }
    # Solo se retira este archivo de desarrollo del paquete recién generado.
    $development = Join-Path $apiOut 'appsettings.Development.json'
    if (Test-Path -LiteralPath $development) { Remove-Item -LiteralPath $development }
    Invoke-Paso 'Compilando web' { npm.cmd --prefix SistemaHotelero.Web run build }
    $webSource = Join-Path $repo 'SistemaHotelero.Web/dist/SistemaHotelero.Web/browser'
    if (-not (Test-Path -LiteralPath (Join-Path $webSource 'index.html'))) { throw 'No se encontró la web compilada.' }
    Copy-Item -LiteralPath $webSource -Destination (Join-Path $package 'web') -Recurse
    $publicConfig = if ($ApiUrl) { @{ apiBaseUrl = $ApiUrl } } else { @{} }
    $configJs = '/** URL pública del backend; no contiene secretos. */' + [Environment]::NewLine +
        'globalThis.HOTELHUB_CONFIG = ' + ($publicConfig | ConvertTo-Json -Compress) + ';'
    [IO.File]::WriteAllText((Join-Path $package 'web/hotel-config.js'), $configJs, [Text.UTF8Encoding]::new($false))
    Copy-Item -LiteralPath (Join-Path $repo 'Despliegue/firebase.json') -Destination $package
    & (Join-Path $PSScriptRoot 'Conservar-RecursosWeb.ps1') -Destino (Join-Path $package 'web')
    Invoke-Paso 'Compilando móvil' { npm.cmd --prefix SistemaHotelero.Movil run build }
    if ($ApiUrl) {
        [IO.File]::WriteAllText((Join-Path $repo 'SistemaHotelero.Movil/www/assets/hotel-config.js'), $configJs, [Text.UTF8Encoding]::new($false))
    }
    if ($GenerarApk) {
        Push-Location (Join-Path $repo 'SistemaHotelero.Movil')
        $originalJava = $env:JAVA_HOME
        try {
            Invoke-Paso 'Sincronizando Android' { node node_modules/@capacitor/cli/bin/capacitor sync android }
            $androidJbr = 'C:/Program Files/Android/Android Studio/jbr'
            if (Test-Path -LiteralPath $androidJbr) { $env:JAVA_HOME = $androidJbr }
            Invoke-Paso 'Generando APK debug para pruebas físicas' { ./android/gradlew.bat -p android assembleDebug --offline --console=plain }
            Copy-Item -LiteralPath 'android/app/build/outputs/apk/debug/app-debug.apk' -Destination $package
        } finally {
            $env:JAVA_HOME = $originalJava
            Pop-Location
        }
    }
    $summary = @{
        generado = (Get-Date).ToString('o')
        apiUrl = $ApiUrl
        firebaseProjectId = $FirebaseProjectId
        conexionConfigurada = [bool]$ApiUrl
        proyectoFirebaseIndicado = [bool]$FirebaseProjectId
        apkDebug = [bool]$GenerarApk
        publicado = $false
    }
    $summary | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $package 'publicacion.json') -Encoding utf8
    Write-Host "Paquete preparado: $package"
    if (-not $ApiUrl) { Write-Warning 'Paquete de preparación: falta ApiUrl. No desplegar la web todavía.' }
    if (-not $FirebaseProjectId) { Write-Warning 'Falta seleccionar el proyecto Firebase antes de publicar.' }
} finally {
    Pop-Location
}