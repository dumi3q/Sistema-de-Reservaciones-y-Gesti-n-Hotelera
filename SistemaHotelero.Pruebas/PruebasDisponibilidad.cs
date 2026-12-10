using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Pruebas.Infraestructura;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas;

/* Punto 2: disponibilidad y cotización.
   Los montos esperados salen de la carga inicial (DatosHospedaje.sql):
   Simple = 60 por noche, IVA hospedaje 13 %, fin de semana +15 %, anticipo 30 % del total. */
[Collection(ColeccionBase.Nombre)]
public class PruebasDisponibilidad : PruebasBase
{
    public PruebasDisponibilidad(EntornoPruebas entorno) : base(entorno) { }

    // Primer lunes desde la fecha dada (dos noches lunes y martes: sin recargo de fin de semana)
    private static DateOnly ProximoLunes(DateOnly desde)
    {
        while (desde.DayOfWeek != DayOfWeek.Monday)
            desde = desde.AddDays(1);
        return desde;
    }

    [Fact]
    public async Task Buscar_RespetaLaCapacidad()
    {
        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IDisponibilidadLN>();
        var inicio = Ventana(3);

        // Ningún tipo admite 5 adultos
        var cinco = await ln.BuscarAsync(new clsFiltroDisponibilidad { FechaInicio = inicio, FechaFin = inicio.AddDays(1), Adultos = 5 });
        Exito(cinco);
        Assert.Empty(cinco.Data!);

        // 4 adultos y 2 niños: solo Suite Presidencial y Familiar
        var familia = await ln.BuscarAsync(new clsFiltroDisponibilidad { FechaInicio = inicio, FechaFin = inicio.AddDays(1), Adultos = 4, Ninos = 2 });
        Exito(familia);
        Assert.NotEmpty(familia.Data!);
        Assert.All(familia.Data!, x => Assert.Contains(x.TipoHabitacionNombre, new[] { "Suite Presidencial", "Familiar" }));
    }

    [Fact]
    public async Task Buscar_FechasInvalidas_FallaValidacion()
    {
        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IDisponibilidadLN>();

        FallaCon(await ln.BuscarAsync(new clsFiltroDisponibilidad { FechaInicio = Ventana(3), FechaFin = Ventana(3), Adultos = 1 }),
            CodigosRespuesta.Validacion);

        FallaCon(await ln.BuscarAsync(new clsFiltroDisponibilidad { FechaInicio = Hoy.AddDays(-1), FechaFin = Hoy.AddDays(1), Adultos = 1 }),
            CodigosRespuesta.Validacion);
    }

    [Fact]
    public async Task Cotizar_CalculaDescuentoImpuestoYAnticipo()
    {
        var lunes = ProximoLunes(Ventana(4));
        var habitacionId = await HabitacionLibreAsync(lunes, lunes.AddDays(2), "Simple");
        var cliente = await CrearClienteAsync(porcentajeDescuento: 10);

        using var alcance = Entorno.NuevoAlcance();
        var cotizacion = await alcance.Obtener<IDisponibilidadLN>().CotizarAsync(
            Solicitud(cliente.Id, habitacionId, lunes, lunes.AddDays(2)));

        Exito(cotizacion);
        var c = cotizacion.Data!;
        Assert.Equal(2, c.Noches);
        Assert.Equal(120.00m, c.Subtotal);            // 2 x 60
        Assert.Equal(12.00m, c.Descuento);            // 10 %
        Assert.Equal(14.04m, c.Impuestos);            // 13 % de 108
        Assert.Equal(122.04m, c.Total);
        Assert.Equal(36.61m, c.AnticipoRequerido);    // 30 % del total
    }

    [Fact]
    public async Task Cotizar_ViernesTieneRecargoDeFinDeSemana()
    {
        var viernes = ProximoLunes(Ventana(4)).AddDays(4);
        var habitacionId = await HabitacionLibreAsync(viernes, viernes.AddDays(1), "Simple");
        var cliente = await CrearClienteAsync();

        using var alcance = Entorno.NuevoAlcance();
        var cotizacion = await alcance.Obtener<IDisponibilidadLN>().CotizarAsync(
            Solicitud(cliente.Id, habitacionId, viernes, viernes.AddDays(1)));

        Exito(cotizacion);
        var noche = Assert.Single(cotizacion.Data!.Habitaciones[0].Noches);
        Assert.Equal(60.00m, noche.TarifaBase);
        Assert.Equal(9.00m, noche.AjusteTarifa);      // 15 %
        Assert.Equal(69.00m, noche.TarifaFinal);
    }

    [Fact]
    public async Task Cotizar_MasPersonasQueLaCapacidad_Falla()
    {
        var inicio = Ventana(3);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(1), "Simple");
        var cliente = await CrearClienteAsync();

        using var alcance = Entorno.NuevoAlcance();
        var cotizacion = await alcance.Obtener<IDisponibilidadLN>().CotizarAsync(
            Solicitud(cliente.Id, habitacionId, inicio, inicio.AddDays(1), adultos: 2));

        FallaCon(cotizacion, CodigosRespuesta.Validacion);
    }

    [Fact]
    public async Task Cotizar_HabitacionEnMantenimientoHoy_NoSeOfrece()
    {
        var habitacionId = await HabitacionLibreAsync(Hoy, Hoy.AddDays(1));
        var cliente = await CrearClienteAsync();

        using var alcance = Entorno.NuevoAlcance();
        Exito(await alcance.Obtener<IHabitacionLN>().CambiarEstadoAsync(habitacionId,
            new clsCambioEstadoHabitacion { EstadoNuevo = 5, Motivo = "Prueba: fuga" }, UsuarioId));

        var disponibles = await alcance.Obtener<IDisponibilidadLN>().BuscarAsync(
            new clsFiltroDisponibilidad { FechaInicio = Hoy, FechaFin = Hoy.AddDays(1), Adultos = 1 });
        Exito(disponibles);
        Assert.DoesNotContain(disponibles.Data!, x => x.HabitacionId == habitacionId);

        var cotizacion = await alcance.Obtener<IDisponibilidadLN>().CotizarAsync(
            Solicitud(cliente.Id, habitacionId, Hoy, Hoy.AddDays(1)));
        FallaCon(cotizacion, CodigosRespuesta.Conflicto);
    }
}
