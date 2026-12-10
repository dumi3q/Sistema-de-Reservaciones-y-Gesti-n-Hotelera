using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Pruebas.Infraestructura;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas;

// Solicitudes de servicio y reportes
[Collection(ColeccionBase.Nombre)]
public class PruebasSolicitudesReportes : PruebasBase
{
    public PruebasSolicitudesReportes(EntornoPruebas entorno) : base(entorno) { }

    private async Task<int> TipoSolicitudIdAsync(string nombre)
    {
        using var alcance = Entorno.NuevoAlcance();
        return await alcance.Contexto.TiposSolicituds.Where(x => x.Nombre == nombre).Select(x => x.Id).SingleAsync();
    }

    [Fact]
    public async Task Solicitud_FlujoCompleto_QuedaEnElHistorial()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));
        var tipoId = await TipoSolicitudIdAsync("Toallas y blancos");

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<ISolicitudServicioLN>();

        var creada = await ln.CrearPorPersonalAsync(new clsNuevaSolicitud
        {
            HabitacionId = habitacionId,
            TipoSolicitudId = tipoId,
            Descripcion = "Prueba: dos toallas extra"
        }, UsuarioId);
        Exito(creada);
        Assert.Equal((byte)EstadoSolicitud.Pendiente, creada.Data!.Estado);
        Assert.Equal((byte)PrioridadSolicitud.Media, creada.Data.Prioridad);

        var id = creada.Data.Id;
        Exito(await ln.AsignarAsync(id, new clsAsignacionSolicitud { AsignadoAUsuarioId = UsuarioId }, UsuarioId));
        Exito(await ln.IniciarAsync(id, UsuarioId));
        var completada = await ln.CompletarAsync(id, "Entregadas", UsuarioId);

        Exito(completada);
        Assert.Equal((byte)EstadoSolicitud.Completada, completada.Data!.Estado);
        Assert.NotNull(completada.Data.FechaCompletadaUtc);
        Assert.Equal(4, completada.Data.Historial.Count);   // creada, asignada, en proceso, completada
    }

    [Fact]
    public async Task Solicitud_NoSePuedeIniciarSinAsignar()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));
        var tipoId = await TipoSolicitudIdAsync("Plomería");

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<ISolicitudServicioLN>();

        var creada = await ln.CrearPorPersonalAsync(new clsNuevaSolicitud
        {
            HabitacionId = habitacionId,
            TipoSolicitudId = tipoId,
            Descripcion = "Prueba: gotea el lavamanos"
        }, UsuarioId);
        Exito(creada);

        FallaCon(await ln.IniciarAsync(creada.Data!.Id, UsuarioId), CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task Solicitud_HuespedSinEstadiaEnLaHabitacion_Responde403()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));
        var tipoId = await TipoSolicitudIdAsync("Amenidades");

        using var alcance = Entorno.NuevoAlcance();
        var respuesta = await alcance.Obtener<ISolicitudServicioLN>().CrearPropiaAsync(new clsNuevaSolicitud
        {
            HabitacionId = habitacionId,
            TipoSolicitudId = tipoId,
            Descripcion = "Prueba: jabón"
        }, UsuarioId);

        FallaCon(respuesta, CodigosRespuesta.NoPermitido);
    }

    [Fact]
    public async Task Reportes_CuentanLasNochesYLosIngresosDeLaVentana()
    {
        var inicio = Ventana(13);
        var fin = inicio.AddDays(2);
        var habitacionId = await HabitacionLibreAsync(inicio, fin);
        var cliente = await CrearClienteAsync();
        var confirmada = await ReservaConfirmadaAsync(cliente.Id, habitacionId, inicio, fin);

        // Una pendiente en la misma ventana: cuenta como reserva pero no como noche vendida ni ingreso
        var otraHabitacion = await HabitacionLibreAsync(inicio, fin);
        await CrearReservaAsync(cliente.Id, otraHabitacion, inicio, fin);

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IReporteHospedajeLN>();
        var filtro = new clsFiltroReporte { Desde = inicio, Hasta = fin };

        var ocupacion = await ln.OcupacionAsync(filtro);
        Exito(ocupacion);
        Assert.Equal(2, ocupacion.Data!.Dias);
        Assert.Equal(2, ocupacion.Data.NochesOcupadas);
        Assert.Equal(2, ocupacion.Data.PorDia.Count);
        Assert.All(ocupacion.Data.PorDia, x => Assert.Equal(1, x.Ocupadas));

        var reservaciones = await ln.ReservacionesAsync(filtro);
        Exito(reservaciones);
        Assert.Equal(2, reservaciones.Data!.Total);
        Assert.Equal(2, reservaciones.Data.NochesVendidas);
        Assert.Equal(confirmada.Total, reservaciones.Data.Ingresos);
        Assert.Equal(1, reservaciones.Data.PorEstado.Single(x => x.Estado == (byte)EstadoReservacion.PendientePago).Cantidad);
    }
}
