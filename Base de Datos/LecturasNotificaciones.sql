-- Ejecutar sobre HotelDB. Cambio aditivo e idempotente; no borra ni modifica registros operativos.
IF OBJECT_ID(N'dbo.LecturasNotificaciones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LecturasNotificaciones (
        UsuarioId int NOT NULL,
        Clave varchar(120) NOT NULL,
        LeidaUtc datetime2(0) NOT NULL,
        CONSTRAINT PK_LecturasNotificaciones PRIMARY KEY (UsuarioId, Clave),
        CONSTRAINT FK_LecturasNotificaciones_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios(Id)
    );
END;
GO
