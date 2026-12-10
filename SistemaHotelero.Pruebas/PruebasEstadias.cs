using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Pruebas.Infraestructura;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas;

// Puntos 6 y 7: check-in y check-out. Usan la fecha de hoy porque el check-in solo se hace el día de entrada.
[Collection(ColeccionBase.Nombre)]
public class PruebasEstadias : PruebasBase
{
    public PruebasEstadias(EntornoPruebas entorno) : base(entorno) { }

    [Fact]
    public async Task CheckIn_SinConfirmar_Responde409()
    {
        var habitacionId = await HabitacionLibreAsync(Hoy, Hoy.AddDays(1));
        var cliente = await CrearClienteAsync();
        var reserva = await CrearReservaAsync(cliente.Id, habitacionId, Hoy, Hoy.AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        FallaCon(await alcance.Obtener<IEstadiaLN>().CheckInAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task CheckIn_AntesDeLaFechaDeEntrada_Responde409()
    {
        var inicio = Ventana(12);
        var habitacionId = await HabitacionLibreAsync(inicio, inicio.AddDays(1));
        var cliente = await CrearClienteAsync();
        var reserva = await ReservaConfirmadaAsync(cliente.Id, habitacionId, inicio, inicio.AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        FallaCon(await alcance.Obtener<IEstadiaLN>().CheckInAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);
    }

    [Fact]
    public async Task CheckIn_HabitacionEnLimpieza_Responde409()
    {
        var habitacionId = await HabitacionLibreAsync(Hoy, Hoy.AddDays(1));
        var cliente = await CrearClienteAsync();
        var reserva = await ReservaConfirmadaAsync(cliente.Id, habitacionId, Hoy, Hoy.AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        Exito(await alcance.Obtener<IHabitacionLN>().CambiarEstadoAsync(habitacionId,
            new clsCambioEstadoHabitacion { EstadoNuevo = (byte)EstadoHabitacion.EnLimpieza }, UsuarioId));

        FallaCon(await alcance.Obtener<IEstadiaLN>().CheckInAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);
    }

    // Recorrido completo: check-in -> saldo pendiente -> pago -> check-out
    [Fact]
    public async Task CheckIn_Y_CheckOut_ConSaldoCero()
    {
        var habitacionId = await HabitacionLibreAsync(Hoy, Hoy.AddDays(2));
        var cliente = await CrearClienteAsync();
        var reserva = await ReservaConfirmadaAsync(cliente.Id, habitacionId, Hoy, Hoy.AddDays(2));

        // --- Check-in ---
        using (var alcance = Entorno.NuevoAlcance())
        {
            var checkIn = await alcance.Obtener<IEstadiaLN>().CheckInAsync(reserva.Id, UsuarioId);
            Exito(checkIn);

            var acceso = Assert.Single(checkIn.Data!.Accesos);
            Assert.Matches("^[0-9]{6}$", acceso.CodigoAcceso);
            Assert.True(acceso.ExpiraUtc > DateTime.UtcNow);
        }

        Assert.Equal((byte)EstadoHabitacion.Ocupada, await EstadoHabitacionAsync(habitacionId));

        var enCurso = await ObtenerReservaAsync(reserva.Id);
        Assert.Equal((byte)EstadoReservacion.EnCurso, enCurso.Estado);
        Assert.Equal((byte)EstadoEstadia.Activa, enCurso.Habitaciones[0].EstadoEstadia);

        // El hospedaje quedó cargado a la cuenta: debe el total menos el anticipo
        Assert.Equal(enCurso.Total - enCurso.AnticipoRequerido, enCurso.Saldo);

        using (var verificacion = Entorno.NuevoAlcance())
        {
            var cargo = await verificacion.Contexto.CargosCuenta
                .SingleAsync(x => x.CuentaId == enCurso.CuentaId && x.Tipo == (byte)TipoCargo.Hospedaje);
            Assert.Equal(enCurso.Total, cargo.Total);

            // El código de acceso no se guarda en claro, solo su hash
            var accesoGuardado = await verificacion.Contexto.AccesosEstadia
                .SingleAsync(x => x.EstadiaId == enCurso.Habitaciones[0].EstadiaId);
            Assert.Equal(64, accesoGuardado.IdentificadorAcceso.Length);
        }

        // --- Check-out con saldo pendiente: no se permite ---
        using (var alcance = Entorno.NuevoAlcance())
            FallaCon(await alcance.Obtener<IEstadiaLN>().CheckOutAsync(reserva.Id, UsuarioId), CodigosRespuesta.Conflicto);

        // --- Se paga el saldo y ahora sí ---
        await PagarAsync(enCurso.CuentaId!.Value, enCurso.Saldo!.Value);

        using (var alcance = Entorno.NuevoAlcance())
        {
            var checkOut = await alcance.Obtener<IEstadiaLN>().CheckOutAsync(reserva.Id, UsuarioId);
            Exito(checkOut);
            Assert.Single(checkOut.Data!.HabitacionesEnLimpieza);
        }

        Assert.Equal((byte)EstadoHabitacion.EnLimpieza, await EstadoHabitacionAsync(habitacionId));

        var finalizada = await ObtenerReservaAsync(reserva.Id);
        Assert.Equal((byte)EstadoReservacion.Finalizada, finalizada.Estado);
        Assert.Equal((byte)EstadoEstadia.Finalizada, finalizada.Habitaciones[0].EstadoEstadia);
        Assert.Equal(0m, finalizada.Saldo);

        // Salida anticipada: la noche de hoy en adelante queda libre para otros
        Assert.Equal(0, await NochesActivasAsync(habitacionId, Hoy, Hoy.AddDays(2)));

        using var final = Entorno.NuevoAlcance();
        Assert.False(await final.Contexto.AccesosEstadia.AnyAsync(
            x => x.EstadiaId == finalizada.Habitaciones[0].EstadiaId && x.FechaRevocacionUtc == null));
    }

    [Fact]
    public async Task EstadiaActiva_SeEncuentraPorHabitacion()
    {
        var habitacionId = await HabitacionLibreAsync(Hoy, Hoy.AddDays(1));
        var cliente = await CrearClienteAsync();
        var reserva = await ReservaConfirmadaAsync(cliente.Id, habitacionId, Hoy, Hoy.AddDays(1));

        using var alcance = Entorno.NuevoAlcance();
        var ln = alcance.Obtener<IEstadiaLN>();

        FallaCon(await ln.ObtenerActivaPorHabitacionAsync(habitacionId), CodigosRespuesta.NoEncontrado);

        Exito(await ln.CheckInAsync(reserva.Id, UsuarioId));

        var activa = await ln.ObtenerActivaPorHabitacionAsync(habitacionId);
        Exito(activa);
        Assert.Equal(reserva.Id, activa.Data!.ReservacionId);
        Assert.Equal(cliente.Id, activa.Data.ClienteId);
    }
}
