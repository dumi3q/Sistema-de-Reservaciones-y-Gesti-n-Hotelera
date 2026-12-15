<#
.SYNOPSIS
Comprueba HTTPS y CORS después de publicar, sin crear usuarios ni modificar datos.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [uri] $WebUrl,
    [Parameter(Mandatory)] [uri] $ApiUrl
)
$ErrorActionPreference = 'Stop'
if ($WebUrl.Scheme -ne 'https' -or $ApiUrl.Scheme -ne 'https' -or
    $WebUrl.UserInfo -or $ApiUrl.UserInfo -or $WebUrl.Query -or $ApiUrl.Query -or
    $WebUrl.Fragment -or $ApiUrl.Fragment -or $ApiUrl.AbsolutePath.TrimEnd('/') -ne '/api' -or
    $WebUrl.AbsolutePath -ne '/') {
    throw 'Usá el origen HTTPS de la web y la URL HTTPS de la API terminada en /api, sin credenciales.'
}
# Ngrok gratuito requiere esta cabecera para devolver JSON a clientes de navegador.
$apiHeaders = @{}
if ($ApiUrl.Host -match '\.(ngrok-free\.dev|ngrok-free\.app|ngrok\.app|ngrok\.dev)$') {
    $apiHeaders['ngrok-skip-browser-warning'] = '1'
}
$webOrigin = $WebUrl.GetLeftPart([UriPartial]::Authority)
$apiOrigin = $ApiUrl.GetLeftPart([UriPartial]::Authority)
$web = Invoke-WebRequest -Uri $webOrigin -SkipHttpErrorCheck
if ($web.StatusCode -ne 200) { throw 'La web no responde HTTP 200.' }
$config = Invoke-WebRequest -Uri "$webOrigin/hotel-config.js" -SkipHttpErrorCheck
if ($config.StatusCode -ne 200 -or -not $config.Content.Contains($ApiUrl.AbsoluteUri.TrimEnd('/'))) {
    throw 'La web no contiene la dirección de la API esperada.'
}
$health = Invoke-WebRequest -Uri "$apiOrigin/health/live" -Headers ($apiHeaders + @{ Origin = $webOrigin }) -SkipHttpErrorCheck
if ($health.StatusCode -ne 200 -or (ConvertFrom-Json $health.Content).estado -ne 'activo') {
    throw 'El proceso de la API no responde correctamente.'
}
if ($health.Headers['Access-Control-Allow-Origin'] -ne $webOrigin) { throw 'Falta permitir el origen exacto de la web en CORS.' }
$denied = Invoke-WebRequest -Uri "$apiOrigin/health/live" -Headers ($apiHeaders + @{ Origin = 'https://origen-no-permitido.invalid' }) -SkipHttpErrorCheck
if ($denied.Headers['Access-Control-Allow-Origin']) { throw 'CORS está permitiendo un origen no autorizado.' }
$preflight = Invoke-WebRequest -Uri "$apiOrigin/api/Auth/perfil" -Method Options -Headers @{
    Origin = $webOrigin
    'Access-Control-Request-Method' = 'GET'
    'Access-Control-Request-Headers' = $(if ($apiHeaders.Count) { 'authorization,ngrok-skip-browser-warning' } else { 'authorization' })
} -SkipHttpErrorCheck
if ($preflight.StatusCode -ne 204 -or $preflight.Headers['Access-Control-Allow-Origin'] -ne $webOrigin) {
    throw 'La verificación previa del navegador no permite Authorization.'
}
$private = Invoke-WebRequest -Uri "$apiOrigin/api/Auth/perfil" -Headers $apiHeaders -SkipHttpErrorCheck
if ($private.StatusCode -ne 401) { throw 'El perfil privado debe rechazar peticiones sin sesión.' }
$route = Invoke-WebRequest -Uri "$webOrigin/login" -SkipHttpErrorCheck
if ($route.StatusCode -ne 200 -or -not $route.Content.Contains('<app-root')) { throw 'El fallback de rutas Angular no está configurado.' }
Write-Host 'HTTPS, configuración pública, rutas Angular, API, preflight, CORS y perfil protegido: OK.'
Write-Host 'La comprobación de proceso no sustituye el recorrido autenticado contra SQL ni la prueba física Android.'