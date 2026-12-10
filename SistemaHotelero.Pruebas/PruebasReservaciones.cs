using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Pruebas.Infraestructura;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas;

// Puntos 3, 4 y 5: reservas, concurrencia, anticipo y vencimiento
[Collection(ColeccionBase.Nombre)]
public class PruebasReservaciones : PruebasBase
{
    public PruebasReservaciones(EntornoPruebas entorno) : base(entorno) { }

    [Fact]
    public async Task Crear_OcupaLasNoches_YCancelarLasLibera()
    {
        var inicio = Ventana(5);
        var fin = inicio.AddDays(2);
        var habitacionId = await HabitacionLibreAsync(inicio, fin);
        var cliente = await CrearClienteAsync();

        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, fin);
        Assert.Equal((byte)EstadoReservacion.PendientePago, reserva.Estado);
        Assert.StartsWith("HOT", reserva.Codigo);
        Assert.NotNull(reserva.CuentaId);
        Assert.Equal(2, await NochesActivasAsync(habitacionId, inicio, fin));

        using (var alcance = Entorno.NuevoAlcance())
        {
            var cancelada = await alcance.Obtener<IReservacionLN>().CancelarAsync(reserva.Id, "Prueba: el cliente desiste", UsuarioId);
            Exito(cancelada);
            Assert.Equal((byte)EstadoReservacion.Cancelada, cancelada.Data!.Estado);
        }

        Assert.Equal(0, await NochesActivasAsync(habitacionId, inicio, fin));

        // Las noches liberadas se pueden volver a reservar
        await CrearReservaAsync(cliente.Id, habitacionId, inicio, fin);
    }

    [Fact]
    public async Task Crear_HabitacionYaReservada_Responde409()
    {
        var inicio = Ventana(6);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(3));
        var cliente = await CrearClienteAsync();
        await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(3));

        // Se cruza solo en una noche
        using var alcance = Entorno.NuevoAlcance();
        var cruzada = await alcance.Obtener<IReservacionLN>().CrearAsync(
            Solicitud(cliente.Id, habitacionId, inicio.AddDays(2), inicio.AddDays(4)), UsuarioId);

        FallaCon(cruzada, CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task Crear_SalidaIgualAEntradaDeOtra_SiSePermite()
    {
        var inicio = Ventana(6).AddDays(5);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(4));
        var cliente = await CrearClienteAsync();

        // [inicio, inicio+2) y [inicio+2, inicio+4): una sale el mismo día que la otra entra
        await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(2));
        await CrearReservaAsync(cliente.Id, habitacionId, inicio.AddDays(2), inicio.AddDays(4));

        Assert.Equal(4, await NochesActivasAsync(habitacionId, inicio, inicio.AddDays(4)));
    }

    [Fact]
    public async Task Modificar_CambiaLasFechas_YLiberaLasAnteriores()
    {
        var inicio = Ventana(7);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(8));
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(2));

        using (var alcance = Entorno.NuevoAlcance())
        {
            var modificada = await alcance.Obtener<IReservacionLN>().ModificarAsync(
                reserva.Id, Solicitud(cliente.Id, habitacionId, inicio.AddDays(5), inicio.AddDays(8)), UsuarioId);

            Exito(modificada);
            Assert.Equal(inicio.AddDays(5), modificada.Data!.FechaInicio);
            Assert.Equal(3, modificada.Data.Noches);
            Assert.True(modificada.Data.Total > reserva.Total);
        }

        Assert.Equal(0, await NochesActivasAsync(habitacionId, inicio, inicio.AddDays(2)));
        Assert.Equal(3, await NochesActivasAsync(habitacionId, inicio.AddDays(5), inicio.AddDays(8)));

        using var historial = Entorno.NuevoAlcance();
        var cambios = await historial.Obtener<IReservacionLN>().ListarHistorialAsync(reserva.Id);
        Exito(cambios);
        Assert.Contains(cambios.Data!, x => x.Motivo != null && x.Motivo.StartsWith("Reserva modificada"));
    }

    [Fact]
    public async Task Modificar_AFechasOcupadas_Responde409_YNoCambiaNada()
    {
        var inicio = Ventana(8);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(6));
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(2));
        await CrearReservaAsync(cliente.Id, habitacionId, inicio.AddDays(4), inicio.AddDays(6));

        using (var alcance = Entorno.NuevoAlcance())
        {
            var respuesta = await alcance.Obtener<IReservacionLN>().ModificarAsync(
                reserva.Id, Solicitud(cliente.Id, habitacionId, inicio.AddDays(3), inicio.AddDays(5)), UsuarioId);
            FallaCon(respuesta, CodigosRespuesta.Conflicto);
        }

        // La reserva original sigue igual y con sus noches
        var original = await ObtenerReservaAsync(reserva.Id);
        Assert.Equal(inicio, original.FechaInicio);
        Assert.Equal(2, await NochesActivasAsync(habitacionId, inicio, inicio.AddDays(2)));
    }

    // Punto 4: dos solicitudes simultáneas por la misma habitación y fechas
    [Fact]
    public async Task Concurrencia_DosReservasALaVez_SoloEntraUna()
    {
        var inicio = Ventana(9);
        var fin = inicio.AddDays(2);
        var habitacionId = await HabitacionLibreAsync(inicio, fin);
        var clienteA = await CrearClienteAsync();
        var clienteB = await CrearClienteAsync();

        // Cada una con su propio DbContext, como dos peticiones HTTP distintas
        using var alcanceA = Entorno.NuevoAlcance();
        using var alcanceB = Entorno.NuevoAlcance();

        var tareaA = Task.Run(() => alcanceA.Obtener<IReservacionLN>()
            .CrearAsync(Solicitud(clienteA.Id, habitacionId, inicio, fin), UsuarioId));
        var tareaB = Task.Run(() => alcanceB.Obtener<IReservacionLN>()
            .CrearAsync(Solicitud(clienteB.Id, habitacionId, inicio, fin), UsuarioId));

        var resultados = await Task.WhenAll(tareaA, tareaB);

        Assert.Equal(1, resultados.Count(x => x.Success));
        var rechazada = Assert.Single(resultados, x => !x.Success);
        Assert.Equal(CodigosRespuesta.Conflicto, rechazada.Codigo);

        // En la base quedan solo las noches de la reserva que entró
        Assert.Equal(2, await NochesActivasAsync(habitacionId, inicio, fin));
    }

    // Punto 5: anticipo
    [Fact]
    public async Task Confirmar_SinAnticipo_Responde409_YConAnticipo_Confirma()
    {
        var inicio = Ventana(10);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(2));
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(2));

        using (var alcance = Entorno.NuevoAlcance())
            FallaCon(await alcance.Obtener<IReservacionLN>().ConfirmarAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);

        // Un pago menor al anticipo todavía no alcanza
        await PagarAsync(reserva.CuentaId!.Value, reserva.AnticipoRequerido - 1);
        using (var alcance = Entorno.NuevoAlcance())
            FallaCon(await alcance.Obtener<IReservacionLN>().ConfirmarAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);

        await PagarAsync(reserva.CuentaId!.Value, 1);
        using (var alcance = Entorno.NuevoAlcance())
        {
            var confirmada = await alcance.Obtener<IReservacionLN>().ConfirmarAsync(reserva.Id, UsuarioId);
            Exito(confirmada);
            Assert.Equal((byte)EstadoReservacion.Confirmada, confirmada.Data!.Estado);
            Assert.Null(confirmada.Data.FechaExpiracionPendienteUtc);
            Assert.Equal(reserva.AnticipoRequerido, confirmada.Data.MontoPagado);
        }

        // Queda el aviso de correo para el servicio del compañero 3
        using var verificacion = Entorno.NuevoAlcance();
        Assert.True(await verificacion.Contexto.NotificacionesCorreos.AnyAsync(
            x => x.ReservacionId == reserva.Id && x.Tipo == (byte)TipoNotificacionCorreo.ReservaConfirmada));
    }

    // Punto 5: vencimiento de una pendiente sin anticipo
    [Fact]
    public async Task Vencer_PendienteSinAnticipo_SeCancelaYLiberaLasNoches()
    {
        var inicio = Ventana(11);
        var fin = inicio.AddDays(2);
        var habitacionId = await HabitacionLibreAsync(inicio, fin);
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, fin);

        // Se adelanta el reloj: el plazo para pagar venció hace una hora
        using (var alcance = Entorno.NuevoAlcance())
            await alcance.Contexto.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE dbo.Reservaciones SET FechaExpiracionPendienteUtc = DATEADD(HOUR, -1, SYSUTCDATETIME()) WHERE Id = {reserva.Id}");

        using (var alcance = Entorno.NuevoAlcance())
        {
            var vencidas = await alcance.Obtener<IReservacionLN>().VencerPendientesAsync();
            Exito(vencidas);
            Assert.True(vencidas.Data >= 1);
        }

        var resultado = await ObtenerReservaAsync(reserva.Id);
        Assert.Equal((byte)EstadoReservacion.Cancelada, resultado.Estado);
        Assert.StartsWith("Vencida", resultado.MotivoCancelacion);
        Assert.Equal(0, await NochesActivasAsync(habitacionId, inicio, fin));
    }

    [Fact]
    public async Task Confirmar_ConPlazoVencido_CancelaEnVezDeConfirmar()
    {
        var inicio = Ventana(11).AddDays(4);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(1));
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(1));
        await PagarAsync(reserva.CuentaId!.Value, reserva.AnticipoRequerido);

        using (var alcance = Entorno.NuevoAlcance())
            await alcance.Contexto.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE dbo.Reservaciones SET FechaExpiracionPendienteUtc = DATEADD(HOUR, -1, SYSUTCDATETIME()) WHERE Id = {reserva.Id}");

        using (var alcance = Entorno.NuevoAlcance())
            FallaCon(await alcance.Obtener<IReservacionLN>().ConfirmarAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);

        Assert.Equal((byte)EstadoReservacion.Cancelada, (await ObtenerReservaAsync(reserva.Id)).Estado);
    }
}
