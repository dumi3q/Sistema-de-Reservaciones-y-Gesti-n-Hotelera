using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Pruebas.Infraestructura;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas;

// Punto 1: clientes, personas, amenidades, fotos, bloqueos y estados de habitación
[Collection(ColeccionBase.Nombre)]
public class PruebasClientesHabitaciones : PruebasBase
{
    public PruebasClientesHabitaciones(EntornoPruebas entorno) : base(entorno) { }

    [Fact]
    public async Task Cliente_SeCreaConSuPersona_YSePuedeModificar()
    {
        var cliente = await CrearClienteAsync();
        Assert.True(cliente.PersonaId > 0);
        Assert.Equal("Cédula", cliente.TipoDocumentoNombre);

        using var alcance = Entorno.NuevoAlcance();
        cliente.Telefono = "70001111";
        var modificado = await alcance.Obtener<IClienteLN>().ModificarAsync(cliente);

        Exito(modificado);
        Assert.Equal("70001111", modificado.Data!.Telefono);
    }

    [Fact]
    public async Task Cliente_DocumentoRepetido_Responde409()
    {
        var cliente = await CrearClienteAsync();

        using var alcance = Entorno.NuevoAlcance();
        var repetido = await alcance.Obtener<IClienteLN>().CrearAsync(new TCliente
        {
            TipoDocumentoId = cliente.TipoDocumentoId,
            NumeroDocumento = cliente.NumeroDocumento,
            Nombres = "Otro",
            Apellidos = "Cliente"
        });

        FallaCon(repetido, CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task Cliente_CorreoInvalido_NoSeCrea()
    {
        using var alcance = Entorno.NuevoAlcance();
        var respuesta = await alcance.Obtener<IClienteLN>().CrearAsync(new TCliente
        {
            Nombres = "Ana",
            Apellidos = "Mora",
            EmailContacto = "ana@"
        });

        FallaCon(respuesta, CodigosRespuesta.Validacion);
    }

    [Fact]
    public async Task Amenidades_SeReemplazaLaListaCompleta()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IHabitacionLN>();
        var amenidades = (await alcance.Obtener<IAmenidadLN>().ListarAsync(true)).Data!.Take(2).ToList();
        var originales = (await ln.ObtenerAsync(new THabitacion { Id = habitacionId })).Data!.Amenidades
            .Select(x => new clsAmenidadAsignada { AmenidadId = x.AmenidadId, Cantidad = x.Cantidad })
            .ToList();

        try
        {
            var dos = await ln.AsignarAmenidadesAsync(habitacionId, amenidades
                .Select(x => new clsAmenidadAsignada { AmenidadId = x.Id, Cantidad = 2 }).ToList());
            Exito(dos);
            Assert.Equal(2, dos.Data!.Amenidades.Count);
            Assert.All(dos.Data.Amenidades, x => Assert.Equal(2, x.Cantidad));

            var una = await ln.AsignarAmenidadesAsync(habitacionId,
                new List<clsAmenidadAsignada> { new() { AmenidadId = amenidades[0].Id, Cantidad = 1 } });
            Exito(una);
            Assert.Single(una.Data!.Amenidades);
        }
        finally
        {
            // Deja la habitación con sus amenidades de antes
            await ln.AsignarAmenidadesAsync(habitacionId, originales);
        }
    }

    [Fact]
    public async Task Fotos_LaPrimeraEsPrincipal_YAlBorrarlaPasaALaSiguiente()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IHabitacionLN>();

        var primera = await ln.AgregarFotoAsync(new TFotoHabitacion { HabitacionId = habitacionId, Url = "/fotos/1.jpg", Orden = 1 });
        var segunda = await ln.AgregarFotoAsync(new TFotoHabitacion { HabitacionId = habitacionId, Url = "/fotos/2.jpg", Orden = 2 });
        Exito(primera);
        Exito(segunda);
        Assert.True(primera.Data!.EsPrincipal);
        Assert.False(segunda.Data!.EsPrincipal);

        Exito(await ln.EliminarFotoAsync(primera.Data.Id));

        using var verificacion = Entorno.NuevoAlcance();
        var principal = await verificacion.Contexto.FotosHabitacions.SingleAsync(x => x.HabitacionId == habitacionId && x.EsPrincipal);
        Assert.Equal(segunda.Data.Id, principal.Id);
    }

    [Fact]
    public async Task Bloqueo_SacaLaHabitacionDeLaDisponibilidad()
    {
        var inicio = Ventana(1);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(2));

        using var alcance = Entorno.NuevoAlcance();
        var bloqueo = await alcance.Obtener<IBloqueoHabitacionLN>().CrearAsync(new TBloqueoHabitacion
        {
            HabitacionId = habitacionId,
            FechaInicio = inicio,
            FechaFin = inicio.AddDays(2),
            Tipo = (byte)TipoBloqueo.Mantenimiento,
            Motivo = "Prueba: pintura"
        }, UsuarioId);
        Exito(bloqueo);

        var disponibles = await alcance.Obtener<IDisponibilidadLN>().BuscarAsync(
            new clsFiltroDisponibilidad { FechaInicio = inicio, FechaFin = inicio.AddDays(1), Adultos = 1 });
        Exito(disponibles);
        Assert.DoesNotContain(disponibles.Data!, x => x.HabitacionId == habitacionId);

        var cliente = await CrearClienteAsync();
        var cotizacion = await alcance.Obtener<IDisponibilidadLN>().CotizarAsync(
            Solicitud(cliente.Id, habitacionId, inicio, inicio.AddDays(1)));
        FallaCon(cotizacion, CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task Bloqueo_SobreNochesReservadas_Responde409()
    {
        var inicio = Ventana(2);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(2));
        var cliente = await CrearClienteAsync();
        await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(2));

        using var alcance = Entorno.NuevoAlcance();
        var bloqueo = await alcance.Obtener<IBloqueoHabitacionLN>().CrearAsync(new TBloqueoHabitacion
        {
            HabitacionId = habitacionId,
            FechaInicio = inicio.AddDays(1),
            FechaFin = inicio.AddDays(3),
            Tipo = (byte)TipoBloqueo.Bloqueo,
            Motivo = "Prueba"
        }, UsuarioId);

        FallaCon(bloqueo, CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task EstadoHabitacion_OcupadaSoloLaPoneElCheckIn()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        var respuesta = await alcance.Obtener<IHabitacionLN>().CambiarEstadoAsync(
            habitacionId, new clsCambioEstadoHabitacion { EstadoNuevo = (byte)EstadoHabitacion.Ocupada }, UsuarioId);

        FallaCon(respuesta, CodigosRespuesta.Validacion);
    }

    [Fact]
    public async Task EstadoHabitacion_CambioManual_QuedaEnElHistorial()
    {
        var habitacionId = await HabitacionLibreAsync(Ventana(0), Ventana(0).AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IHabitacionLN>();

        Exito(await ln.CambiarEstadoAsync(habitacionId,
            new clsCambioEstadoHabitacion { EstadoNuevo = (byte)EstadoHabitacion.EnMantenimiento, Motivo = "Prueba" }, UsuarioId));
        Exito(await ln.CambiarEstadoAsync(habitacionId,
            new clsCambioEstadoHabitacion { EstadoNuevo = (byte)EstadoHabitacion.Disponible }, UsuarioId));

        var historial = await ln.ListarHistorialEstadosAsync(habitacionId);
        Exito(historial);
        Assert.Contains(historial.Data!, x => x.EstadoNuevo == (byte)EstadoHabitacion.EnMantenimiento && x.Motivo == "Prueba");
        Assert.Contains(historial.Data!, x => x.EstadoAnterior == (byte)EstadoHabitacion.EnMantenimiento
                                           && x.EstadoNuevo == (byte)EstadoHabitacion.Disponible);
        Assert.Equal((byte)EstadoHabitacion.Disponible, await EstadoHabitacionAsync(habitacionId));
    }
}
