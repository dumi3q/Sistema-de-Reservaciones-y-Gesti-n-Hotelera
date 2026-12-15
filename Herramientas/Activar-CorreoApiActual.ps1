<#
.SYNOPSIS
Activa Gmail en la API anterior de IIS. El usuario autorizó guardar la clave sin cifrar
únicamente en el archivo privado, con permisos restringidos antes de escribirla.
#>
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Requiere administrador.'}
$dir=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'HotelHub'
$stateFile=Join-Path $dir 'correo-api-actual.json'
$path='C:\inetpub\HotelHubApi\appsettings.Production.json'
$appcmd=Join-Path $env:windir 'System32\inetsrv\appcmd.exe'
$backup=Join-Path $dir ('Correo-'+(Get-Date -Format yyyyMMdd-HHmmss))
$state=@{correcto=$false;error='';archivados=0;respaldo=$backup}
$conn=$null;$tx=$null;$stopped=$false;$written=$false;$credential=$null
try {
 if((Get-FileHash 'C:\inetpub\HotelHubApi\SistemaHotelero.API.dll').Hash -ne '705A3D10BCA9396949B4F34C0BFA78A5446B58D0636594AEDFEDF5B29B45FE27'){throw 'La API instalada no coincide con la versión verificada.'}
 $credential=Import-Clixml -LiteralPath (Join-Path $dir 'gmail.credential.xml')
 if($credential.UserName -ne 'virtualtienda764@gmail.com'){throw 'Remitente no autorizado.'}
 $config=Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
 if($config.Correo.Activo){throw 'SMTP ya está activo; no se volverá a archivar la cola.'}
 New-Item -ItemType Directory -Path $backup -Force | Out-Null
 # El respaldo privado solo admite al usuario actual, SYSTEM y administradores.
 $folderAcl=[Security.AccessControl.DirectorySecurity]::new()
 $folderAcl.SetAccessRuleProtection($true,$false)
 foreach($sid in @($identity.User.Value,'S-1-5-18','S-1-5-32-544')){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid),'FullControl','ContainerInherit,ObjectInherit','None','Allow')
  $folderAcl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $backup -AclObject $folderAcl
 Copy-Item -LiteralPath $path -Destination (Join-Path $backup 'appsettings.Production.json')
 # Quita los permisos heredados de Usuarios ANTES de guardar la contraseña SMTP.
 $acl=[Security.AccessControl.FileSecurity]::new()
 $acl.SetAccessRuleProtection($true,$false)
 foreach($sid in @($identity.User.Value,'S-1-5-18','S-1-5-32-544')){
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid),'FullControl','Allow'))
 }
 $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new('IIS APPPOOL\HotelHubApi','ReadAndExecute','Allow'))
 Set-Acl -LiteralPath $path -AclObject $acl
 & $appcmd stop apppool /apppool.name:HotelHubApi | Out-Null
 if($LASTEXITCODE -ne 0){throw 'No se pudo detener el pool.'}
 $stopped=$true
 $conn=[Data.SqlClient.SqlConnection]::new('Server=localhost\SQLEXPRESS01;Database=HotelDB;Integrated Security=True;Encrypt=True;TrustServerCertificate=True;')
 $conn.Open()
 $cmd=$conn.CreateCommand()
 $cmd.CommandText='SET QUOTED_IDENTIFIER ON;SET ANSI_NULLS ON;SET ANSI_PADDING ON;SET ANSI_WARNINGS ON;SET ARITHABORT ON;SET CONCAT_NULL_YIELDS_NULL ON;SET NUMERIC_ROUNDABORT OFF;'
 [void]$cmd.ExecuteNonQuery()
 $tx=$conn.BeginTransaction([Data.IsolationLevel]::Serializable)
 $cmd.Transaction=$tx
 $cmd.CommandText='SELECT * FROM dbo.NotificacionesCorreo WITH (UPDLOCK,HOLDLOCK) WHERE Estado=1 AND Intentos<3;'
 $table=[Data.DataTable]::new()
 $reader=$cmd.ExecuteReader();$table.Load($reader);$reader.Dispose()
 $table | Export-Clixml -LiteralPath (Join-Path $backup 'avisos-originales.xml') -Depth 10
 $marker='Archivado al activar SMTP: aviso histórico conservado, no enviado. '+(Get-Date -Format yyyyMMdd-HHmmss)
 $cmd.CommandText='UPDATE dbo.NotificacionesCorreo SET Estado=3,UltimoError=@motivo WHERE Estado=1 AND Intentos<3;'
 [void]$cmd.Parameters.AddWithValue('@motivo',$marker)
 $state.archivados=$cmd.ExecuteNonQuery()
 if($state.archivados -ne $table.Rows.Count){throw 'La cola cambió durante el respaldo.'}
 if(-not $config.Correo){$config | Add-Member -NotePropertyName Correo -NotePropertyValue ([pscustomobject]@{})}
 $values=@{Activo=$true;Servidor='smtp.gmail.com';Puerto=587;Remitente=$credential.UserName;Usuario=$credential.UserName;Contrasena=$credential.GetNetworkCredential().Password.Replace(' ','')}
 foreach($entry in $values.GetEnumerator()){$config.Correo | Add-Member -NotePropertyName $entry.Key -NotePropertyValue $entry.Value -Force}
 $config | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath $path -Encoding utf8
 $written=$true
 $tx.Commit();$tx.Dispose();$tx=$null
 & $appcmd start apppool /apppool.name:HotelHubApi | Out-Null
 if($LASTEXITCODE -ne 0){throw 'No se pudo iniciar el pool.'}
 $stopped=$false
 $healthy=$false
 for($i=0;$i -lt 10;$i++){
  $raw=& "$env:windir\System32\curl.exe" --silent --fail --max-time 5 'https://localhost:8443/health/live'
  if($LASTEXITCODE -eq 0 -and ($raw | ConvertFrom-Json).estado -eq 'activo'){$healthy=$true;break}
  Start-Sleep -Seconds 1
 }
 if(-not $healthy){throw 'La comprobación de salud de IIS falló.'}
 $state.correcto=$true;$state.marca=$marker
 @{preparado=$true;activadoIIS=$true;remitente=$credential.UserName;version='API anterior, SMTP básico';fechaUtc=[DateTime]::UtcNow.ToString('O')} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $dir 'gmail-estado.json') -Encoding utf8
}catch{
 $state.error=$_.Exception.Message
 if($tx){$tx.Rollback();$tx.Dispose()}
 if($written){
  & $appcmd stop apppool /apppool.name:HotelHubApi | Out-Null
  $stopped=$true
  Copy-Item -LiteralPath (Join-Path $backup 'appsettings.Production.json') -Destination $path -Force
 }
}finally{
 if($conn){$conn.Dispose()}
 if($credential){$credential.Password.Dispose()}
 if($stopped){& $appcmd start apppool /apppool.name:HotelHubApi | Out-Null}
 $state | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8
}
if(-not $state.correcto){exit 1}
