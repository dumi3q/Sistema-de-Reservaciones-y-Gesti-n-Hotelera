USE [HotelDB];
GO
IF OBJECT_ID(N'dbo.VerificacionesCorreo', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VerificacionesCorreo (
        UsuarioId int NOT NULL CONSTRAINT PK_VerificacionesCorreo PRIMARY KEY,
        Email nvarchar(150) NOT NULL,
        Desafio uniqueidentifier NOT NULL,
        CodigoHash varbinary(32) NULL,
        ExpiraUtc datetime2(7) NULL,
        UltimoEnvioUtc datetime2(7) NULL,
        Intentos int NOT NULL CONSTRAINT DF_VerificacionesCorreo_Intentos DEFAULT 0,
        Verificada bit NOT NULL CONSTRAINT DF_VerificacionesCorreo_Verificada DEFAULT 0,
        VerificadaUtc datetime2(7) NULL,
        Version rowversion NOT NULL,
        CONSTRAINT FK_VerificacionesCorreo_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios(Id),
        CONSTRAINT CK_VerificacionesCorreo_Intentos CHECK (Intentos BETWEEN 0 AND 5)
    );
END;
GO
-- Las cuentas previas no se modifican; los nuevos registros públicos crean su desafío atómicamente.
