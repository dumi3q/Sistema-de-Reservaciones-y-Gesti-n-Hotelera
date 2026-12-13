# Ejecutar con PowerShell 7 y una API local levantada sobre una base de pruebas.
# Solo crea sesiones de prueba. No modifica reservas, pagos, pedidos ni facturas.
# Preparar un huésped sin roles de personal y una cuenta de prueba de ese huésped.
param(
    [Parameter(Mandatory)] [uri] $Api,
    [Parameter(Mandatory)] [PSCredential] $Huesped,
    [Parameter(Mandatory)] [int] $CuentaPropia,
    [Parameter(Mandatory)] [int] $CuentaAjena
)

$ErrorActionPreference = 'Stop'
$base = $Api.AbsoluteUri.TrimEnd('/')

function Confirmar-Respuesta {
    param([string] $Ruta, [int] $Esperado, [string] $Metodo = 'GET',
        [hashtable] $Cabeceras = @{}, [hashtable] $Datos)
    $argumentos = @{
        Uri = "$base$Ruta"
        Method = $Metodo
        Headers = $Cabeceras
        SkipHttpErrorCheck = $true
    }
    if ($Datos) {
        $argumentos.ContentType = 'application/json'
        $argumentos.Body = ConvertTo-Json -InputObject $Datos -Compress
    }
    $respuesta = Invoke-WebRequest @argumentos
    if ([int]$respuesta.StatusCode -ne $Esperado) {
        throw "$Metodo $Ruta esperaba HTTP $Esperado y recibió HTTP $($respuesta.StatusCode)."
    }
    Write-Host "$Metodo $Ruta - HTTP $Esperado"
    if ($respuesta.Content) { ConvertFrom-Json -InputObject $respuesta.Content }
}

Confirmar-Respuesta '/api/Auth/perfil' 401 | Out-Null
$sesion = Confirmar-Respuesta '/api/Auth/login' 200 'POST' @{} @{
    nombreUsuario = $Huesped.UserName
    contrasena = $Huesped.GetNetworkCredential().Password
}
$cabecera = @{ Authorization = "Bearer $($sesion.token)" }

try {
    $perfil = Confirmar-Respuesta '/api/Auth/perfil' 200 'GET' $cabecera
    if ($perfil.PSObject.Properties.Name -notcontains 'permisos' -or
        $perfil.PSObject.Properties.Name -notcontains 'roles') {
        throw 'El perfil debe incluir roles y permisos.'
    }
    Confirmar-Respuesta '/api/Reporte/Ocupacion' 403 'GET' $cabecera | Out-Null
    Confirmar-Respuesta "/api/Cuenta/$CuentaPropia/Pagos" 200 'GET' $cabecera | Out-Null
    Confirmar-Respuesta "/api/Cuenta/$CuentaAjena/Pagos" 404 'GET' $cabecera | Out-Null
    Confirmar-Respuesta '/api/Factura/Listar' 200 'GET' $cabecera | Out-Null
} finally {
    Confirmar-Respuesta '/api/Auth/logout' 204 'POST' @{} @{
        refreshToken = $sesion.refreshToken
    } | Out-Null
}
Confirmar-Respuesta '/api/Auth/perfil' 401 'GET' $cabecera | Out-Null
