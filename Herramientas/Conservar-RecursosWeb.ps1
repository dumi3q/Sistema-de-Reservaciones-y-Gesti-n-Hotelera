<#
.SYNOPSIS
Conserva módulos estáticos recientes para que las pestañas abiertas sobrevivan a un despliegue.
#>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string] $Destino)
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path $PSScriptRoot -Parent) 'artifacts/publicacion'
$target = (Resolve-Path -LiteralPath $Destino).Path
if (-not $target.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'El destino debe ser un paquete de artifacts/publicacion.' }
$count = 0
$packages = Get-ChildItem -LiteralPath $root -Directory | Sort-Object LastWriteTime -Descending
foreach ($package in $packages) {
    $web = Join-Path $package.FullName 'web'
    if (-not (Test-Path -LiteralPath $web) -or $web -eq $target) { continue }
    # Solo archivos del compilador: nunca configuraciones, HTML o archivos privados del backend.
    foreach ($file in Get-ChildItem -LiteralPath $web -File | Where-Object { $_.Name -match '^(main|chunk|styles|polyfills)-[A-Za-z0-9_-]+\.(js|css)$' }) {
        $path = Join-Path $target $file.Name
        if (-not (Test-Path -LiteralPath $path)) { Copy-Item -LiteralPath $file.FullName -Destination $path; $count++ }
    }
}
Write-Output "Recursos anteriores conservados: $count"
