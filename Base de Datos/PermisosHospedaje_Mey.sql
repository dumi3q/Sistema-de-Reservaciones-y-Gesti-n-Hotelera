-- Ejecutar sobre la misma base HotelDB que usa la API.
-- El rol Administrador ya tiene acceso. Asignar los permisos a los demás
-- roles de personal desde el módulo de roles. Las cuentas de huéspedes
-- conservan acceso a sus propios datos sin estos permisos.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

INSERT INTO dbo.Permisos (Codigo, Descripcion)
SELECT nuevos.Codigo, nuevos.Descripcion
FROM (VALUES
    (N'CLIENTES.GESTIONAR', N'Administrar clientes'),
    (N'HABITACIONES.GESTIONAR', N'Administrar habitaciones, tarifas y catálogo de hospedaje'),
    (N'RESERVACIONES.GESTIONAR', N'Administrar reservaciones de huéspedes'),
    (N'ESTADIAS.GESTIONAR', N'Consultar estadías y realizar check-in y check-out'),
    (N'SOLICITUDES.GESTIONAR', N'Crear, asignar y cancelar solicitudes de servicio'),
    (N'SOLICITUDES.ATENDER', N'Gestionar solicitudes asignadas al usuario'),
    (N'REPORTES.VER', N'Consultar reportes de hospedaje')
) AS nuevos(Codigo, Descripcion)
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.Permisos WITH (UPDLOCK, HOLDLOCK)
    WHERE Codigo = nuevos.Codigo
);

COMMIT TRANSACTION;
