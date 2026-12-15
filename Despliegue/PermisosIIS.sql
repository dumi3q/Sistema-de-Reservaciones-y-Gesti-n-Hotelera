-- Ejecutar desde SSMS con permisos administrativos después de crear el pool HotelHubApi.
-- Este ejemplo es para IIS y SQL Server en el mismo equipo. No cambia permisos de otros usuarios.
USE [master];
GO
IF SUSER_ID(N'IIS APPPOOL\HotelHubApi') IS NULL
    CREATE LOGIN [IIS APPPOOL\HotelHubApi] FROM WINDOWS;
GO
USE [HotelDB];
GO
IF USER_ID(N'IIS APPPOOL\HotelHubApi') IS NULL
    CREATE USER [IIS APPPOOL\HotelHubApi] FOR LOGIN [IIS APPPOOL\HotelHubApi];
GO
IF IS_ROLEMEMBER(N'db_datareader', N'IIS APPPOOL\HotelHubApi') <> 1
    ALTER ROLE [db_datareader] ADD MEMBER [IIS APPPOOL\HotelHubApi];
IF IS_ROLEMEMBER(N'db_datawriter', N'IIS APPPOOL\HotelHubApi') <> 1
    ALTER ROLE [db_datawriter] ADD MEMBER [IIS APPPOOL\HotelHubApi];
GRANT EXECUTE TO [IIS APPPOOL\HotelHubApi];
GO
