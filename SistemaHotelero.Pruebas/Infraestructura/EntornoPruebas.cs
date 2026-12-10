using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.AccesoDatos.Implementaciones;
using SistemaHotelero.Dominio.DTO;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.LogicaNegocio.Implementacion;

// Todas las pruebas comparten la misma base: se corren una por una, nunca en paralelo
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace SistemaHotelero.Pruebas.Infraestructura;

[CollectionDefinition(Nombre)]
public class ColeccionBase : ICollectionFixture<EntornoPruebas>
{
    public const string Nombre = "Base de pruebas";
}

/* Se crea una sola vez por corrida:
   arma los mismos servicios que la API, verifica que la conexión sea HotelDB_Pruebas
   y borra los datos de corridas anteriores (reservas, estadías, pagos, solicitudes...). */
public sealed class EntornoPruebas : IDisposable
{
    private const string BaseEsperada = "HotelDB_Pruebas";

    public ServiceProvider Servicios { get; }
    public int UsuarioId { get; }

    public EntornoPruebas()
    {
        var servicios = new ServiceCollection();
        servicios.AddLogging();
        servicios.AddDbContext<HotelContext>(o => o.UseSqlServer(ConexionPruebas.Cadena));
        servicios.AddScoped<IUnidadTrabajoEF, UnidadTrabajoEF>();
        servicios.AddAutoMapper(cfg => { }, typeof(MapeoHospedajeProfile).Assembly);

        servicios.AddScoped<IClienteLN, ClienteLN>();
        servicios.AddScoped<IEdificioLN, EdificioLN>();
        servicios.AddScoped<ITipoHabitacionLN, TipoHabitacionLN>();
        servicios.AddScoped<IAmenidadLN, AmenidadLN>();
        servicios.AddScoped<IHabitacionLN, HabitacionLN>();
        servicios.AddScoped<IBloqueoHabitacionLN, BloqueoHabitacionLN>();
        servicios.AddScoped<IReglaTarifaLN, ReglaTarifaLN>();
        servicios.AddScoped<IDisponibilidadLN, DisponibilidadLN>();
        servicios.AddScoped<IReservacionLN, ReservacionLN>();
        servicios.AddScoped<IEstadiaLN, EstadiaLN>();
        servicios.AddScoped<ISolicitudServicioLN, SolicitudServicioLN>();
        servicios.AddScoped<IReporteHospedajeLN, ReporteHospedajeLN>();

        Servicios = servicios.BuildServiceProvider();

        using var alcance = Servicios.CreateScope();
        var contexto = alcance.ServiceProvider.GetRequiredService<HotelContext>();

        // Seguro: nunca limpiar una base que no sea la de pruebas
        var nombreBase = contexto.Database.SqlQueryRaw<string>("SELECT DB_NAME() AS [Value]").ToList()[0];
        if (!string.Equals(nombreBase, BaseEsperada, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                $"Las pruebas solo corren contra {BaseEsperada} y la conexión apunta a '{nombreBase}'. Revise ConexionPruebas.cs.");

        contexto.Database.ExecuteSqlRaw(ScriptLimpieza);

        UsuarioId = contexto.Usuarios
            .Where(x => x.NombreUsuario == "pruebas")
            .Select(x => x.Id)
            .SingleOrDefault();

        if (UsuarioId == 0)
            throw new InvalidOperationException(
                "No existe el usuario 'pruebas'. Ejecute Base de Datos/Pruebas/HotelDB_Pruebas.sql en SSMS.");
    }

    public Alcance NuevoAlcance() => new(Servicios.CreateScope());

    public void Dispose() => Servicios.Dispose();

    // Orden: primero las tablas hijas. Los catálogos (habitaciones, tipos, tarifas base) se conservan.
    private const string ScriptLimpieza = @"
SET NOCOUNT ON;
BEGIN TRANSACTION;
DELETE FROM dbo.NotificacionesCorreo;
DELETE FROM dbo.DetalleFacturas;
DELETE FROM dbo.Facturas;
DELETE FROM dbo.ReversosPago;
DELETE FROM dbo.Pagos;
DELETE FROM dbo.DescuentosAplicados;
DELETE FROM dbo.CargosCuenta;
DELETE FROM dbo.ReservacionAmenidades;
DELETE FROM dbo.IndisponibilidadesAmenidad;
DELETE FROM dbo.AccesosEstadia;
DELETE FROM dbo.HistorialSolicitudes;
DELETE FROM dbo.SolicitudesServicio;
DELETE FROM dbo.DetallePedidos;
DELETE FROM dbo.HistorialPedidos;
DELETE FROM dbo.PedidosRestaurante;
DELETE FROM dbo.ReservacionesMesa;
DELETE FROM dbo.Estadias;
DELETE FROM dbo.Cuentas;
DELETE FROM dbo.ReservacionNoches;
DELETE FROM dbo.HuespedesReservacion;
DELETE FROM dbo.ReservacionHabitaciones;
DELETE FROM dbo.HistorialReservaciones;
DELETE FROM dbo.Reservaciones;
DELETE FROM dbo.BloqueosHabitacion;
DELETE FROM dbo.HistorialEstadosHabitacion;
DELETE FROM dbo.FotosHabitacion;
DELETE FROM dbo.Clientes;
DELETE FROM dbo.Personas WHERE Id NOT IN (SELECT PersonaId FROM dbo.Usuarios);
DELETE FROM dbo.ReglasTarifa WHERE Nombre LIKE N'Prueba%';
UPDATE dbo.Habitaciones SET Estado = 1 WHERE Estado <> 1;
COMMIT TRANSACTION;";
}

// Un alcance = un DbContext nuevo, como una petición HTTP de la API
public sealed class Alcance : IDisposable
{
    private readonly IServiceScope _alcance;

    public Alcance(IServiceScope alcance)
    {
        _alcance = alcance;
    }

    public T Obtener<T>() where T : notnull => _alcance.ServiceProvider.GetRequiredService<T>();

    public HotelContext Contexto => Obtener<HotelContext>();

    public void Dispose() => _alcance.Dispose();
}
