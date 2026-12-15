using SistemaHotelero.AccesoDatos.Implementaciones;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.API.Servicios;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.LogicaNegocio.Implementacion;

namespace SistemaHotelero.API.Extensiones;

// Dependencias de los módulos de hospedaje (compañero 2).
// Se llama desde Program.cs con builder.Services.AgregarModulosHospedaje();
public static class RegistroHospedaje
{
    public static IServiceCollection AgregarModulosHospedaje(this IServiceCollection services)
    {
        services.AddSingleton<IGeneradorFacturaPdf, SistemaHotelero.API.Controllers.Servicios.GeneradorFacturaPdf>();
        services.AddScoped<IPagoSimuladoLN, PagoSimuladoLN>();
        services.AddScoped<IPagoSimuladoRepositorio, PagoSimuladoRepositorio>();
        services.AddScoped<IVerificacionCorreoLN, VerificacionCorreoLN>();
        services.AddScoped<IVerificacionCorreoRepositorio, VerificacionCorreoRepositorio>();
        services.AddScoped<ICorreoTransaccional, SistemaHotelero.API.Controllers.Servicios.CorreoTransaccional>();
        services.AddScoped<ICodigosCorreo, SistemaHotelero.API.Controllers.Servicios.CodigosCorreo>();

        services.AddScoped<INotificacionLN, NotificacionLN>();
        services.AddScoped<INotificacionRepositorio, NotificacionRepositorio>();

        services.AddScoped<IPanelLN, PanelLN>();
        services.AddScoped<IPanelRepositorio, PanelRepositorio>();

        services.AddScoped<ISalonRestauranteLN, SalonRestauranteLN>();
        services.AddScoped<ISalonRestauranteRepositorio, SalonRestauranteRepositorio>();

        services.AddScoped<IPedidoClienteLN, PedidoClienteLN>();
        services.AddScoped<IPedidoClienteRepositorio, PedidoClienteRepositorio>();

        services.AddScoped<IConfirmacionAnticipoLN, ConfirmacionAnticipoLN>();
        services.AddScoped<IConfirmacionAnticipoRepositorio, ConfirmacionAnticipoRepositorio>();

        services.AddScoped<ICatalogoHospedajeLN, CatalogoHospedajeLN>();
        services.AddScoped<ICatalogoHospedajeRepositorio, CatalogoHospedajeRepositorio>();

        services.AddScoped<IPerfilLN, PerfilLN>();
        services.AddScoped<IPerfilRepositorio, PerfilRepositorio>();

        // Clientes y habitaciones
        services.AddScoped<IClienteLN, ClienteLN>();
        services.AddScoped<IEdificioLN, EdificioLN>();
        services.AddScoped<ITipoHabitacionLN, TipoHabitacionLN>();
        services.AddScoped<IAmenidadLN, AmenidadLN>();
        services.AddScoped<IHabitacionLN, HabitacionLN>();
        services.AddScoped<IBloqueoHabitacionLN, BloqueoHabitacionLN>();
        services.AddScoped<IReglaTarifaLN, ReglaTarifaLN>();

        // Reservas y estadías
        services.AddScoped<IDisponibilidadLN, DisponibilidadLN>();
        services.AddScoped<IReservacionLN, ReservacionLN>();
        services.AddScoped<IEstadiaLN, EstadiaLN>();

        // Solicitudes de servicio
        services.AddScoped<ISolicitudApoyoLN, SolicitudApoyoLN>();
        services.AddScoped<ISolicitudApoyoRepositorio, SolicitudApoyoRepositorio>();
        services.AddScoped<ISolicitudServicioLN, SolicitudServicioLN>();

        // Reportes
        services.AddScoped<IReporteHospedajeLN, ReporteHospedajeLN>();

        // Vence las reservas sin anticipo en segundo plano
        services.AddHostedService<VencimientoReservasServicio>();

        return services;
    }
}
