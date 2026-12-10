namespace SistemaHotelero.Pruebas;

/* Conexión a la base de PRUEBAS (no a HotelDB).
   1. Crear la base una vez ejecutando "Base de Datos/Pruebas/HotelDB_Pruebas.sql" en SSMS.
   2. Cambiar Server por el de cada uno (el mismo que en appsettings.json de la API).
   También se puede definir la variable de entorno HOTEL_PRUEBAS_CONEXION y esta queda ignorada. */
public static class ConexionPruebas
{
    private const string PorDefecto =
        "Server=PABLOV15\\SQLEXPRESS;Database=HotelDB_Pruebas;Trusted_Connection=True;Encrypt=False;TrustServerCertificate=True";

    public static string Cadena =>
        Environment.GetEnvironmentVariable("HOTEL_PRUEBAS_CONEXION") is { Length: > 0 } variable
            ? variable
            : PorDefecto;
}
