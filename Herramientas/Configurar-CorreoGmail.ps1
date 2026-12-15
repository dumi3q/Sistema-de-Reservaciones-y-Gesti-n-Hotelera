<#
.SYNOPSIS
Comprueba Gmail y prepara sus credenciales privadas, o las activa en una API IIS actualizada.
.DESCRIPTION
SoloPreparar no modifica IIS ni requiere administrador. Guarda la contraseña mediante DPAPI
para el usuario actual, fuera del repositorio. UsarPreparada recupera esa credencial local.
La activación en IIS exige administrador y la versión nueva de la API.
#>
[CmdletBinding()]
param(
    [string] $Remitente = 'virtualtienda764@gmail.com',
    [switch] $SoloPreparar,
    [switch] $UsarPreparada
)
$ErrorActionPreference = 'Stop'
$stateDir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'HotelHub'
$credentialPath = Join-Path $stateDir 'gmail.credential.xml'
$statePath = Join-Path $stateDir 'gmail-estado.json'
$configPath = 'C:\inetpub\HotelHubApi\appsettings.Production.json'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# La preparación puede completarse aunque Windows todavía no permita publicar la API.
if (-not $SoloPreparar) {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Abrí PowerShell como administrador para activar el correo en IIS.' }
    if (-not (Test-Path -LiteralPath $configPath)) { throw 'No se encontró la instalación de HotelHubApi.' }
    $raw = & "$env:windir\System32\curl.exe" --silent --show-error --fail --max-time 15 'https://localhost:8443/api/PagoSimulado/Configuracion'
    if ($LASTEXITCODE -ne 0) { throw 'Primero hay que publicar la nueva API de IIS. Podés usar -SoloPreparar para comprobar Gmail por separado.' }
    $features = $raw | ConvertFrom-Json
    if (-not $features.simulado) { throw 'Primero actualizá la API con el paquete nuevo.' }
}

if ($UsarPreparada) {
    if (-not (Test-Path -LiteralPath $credentialPath)) { throw 'Primero ejecutá el asistente con -SoloPreparar.' }
    $credential = Import-Clixml -LiteralPath $credentialPath
    if ($credential -isnot [Management.Automation.PSCredential] -or $credential.UserName -ne $Remitente) { throw 'La credencial preparada no corresponde al remitente.' }
} else {
    $secure = Read-Host 'Contraseña de aplicación de Gmail (16 letras, no tu contraseña normal)' -AsSecureString
    $credential = [Management.Automation.PSCredential]::new($Remitente, $secure)
}

$smtp = $null
$message = $null
$password = $null
try {
    $password = $credential.GetNetworkCredential().Password.Replace(' ', '')
    if ($password -notmatch '^[a-zA-Z]{16}$') { throw 'Usá la contraseña de aplicación de 16 letras que genera Google.' }
    $smtp = [Net.Mail.SmtpClient]::new('smtp.gmail.com', 587)
    $smtp.EnableSsl = $true
    $smtp.UseDefaultCredentials = $false
    $smtp.Credentials = [Net.NetworkCredential]::new($Remitente, $password)
    $smtp.Timeout = 15000
    $message = [Net.Mail.MailMessage]::new($Remitente, $Remitente, 'Prueba de correo HotelHub', 'La configuración de correo del hotel funciona. Este es un mensaje de prueba enviado a tu propia cuenta.')
    try { $smtp.Send($message) } catch { throw 'Gmail rechazó el envío. Revisá la verificación en dos pasos y la contraseña de aplicación. No compartás la clave en el chat.' }

    if ($SoloPreparar) {
        New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
        # Export-Clixml protege la contraseña con DPAPI del usuario de Windows actual.
        $credential | Export-Clixml -LiteralPath $credentialPath
        @{ preparado = $true; activadoIIS = $false; remitente = $Remitente; fechaUtc = [DateTime]::UtcNow.ToString('O') } |
            ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding utf8
        Write-Host 'Gmail comprobado y credencial cifrada preparada. Revisá tu bandeja. Falta activar el correo cuando la API nueva esté publicada.'
    } else {
        $config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        if (-not $config.Correo) { $config | Add-Member -NotePropertyName Correo -NotePropertyValue ([pscustomobject]@{}) }
        $values = @{ Activo = $true; Servidor = 'smtp.gmail.com'; Puerto = 587; Remitente = $Remitente; Usuario = $Remitente; Contrasena = $password }
        # Conserva la fecha inicial para no omitir avisos que siguen pendientes.
        if (-not $config.Correo.EnviarDesdeUtc) { $values.EnviarDesdeUtc = [DateTime]::UtcNow.ToString('O') }
        foreach ($entry in $values.GetEnumerator()) { $config.Correo | Add-Member -NotePropertyName $entry.Key -NotePropertyValue $entry.Value -Force }
        $config.Correo.PSObject.Properties.Remove('DirectorioPruebas')
        $config | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath $configPath -Encoding utf8
        $appcmd = Join-Path $env:windir 'System32\inetsrv\appcmd.exe'
        & $appcmd recycle apppool /apppool.name:HotelHubApi | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'La configuración se guardó, pero falta reiniciar el pool HotelHubApi en IIS.' }
        New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
        @{ preparado = $true; activadoIIS = $true; remitente = $Remitente; fechaUtc = [DateTime]::UtcNow.ToString('O') } |
            ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding utf8
        Write-Host 'Gmail activado. La API enviará los nuevos OTP, recuperaciones y facturas.'
    }
} finally {
    if ($message) { $message.Dispose() }
    if ($smtp) { $smtp.Dispose() }
    $password = $null
    if ($credential) { $credential.Password.Dispose() }
}
