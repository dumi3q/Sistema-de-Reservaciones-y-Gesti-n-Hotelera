using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Pruebas.Infraestructura;

// Ayudas comunes. Cada clase de pruebas hereda de aquí y recibe el entorno compartido.
public abstract class PruebasBase
{
    protected readonly EntornoPruebas Entorno;

    protected PruebasBase(EntornoPruebas entorno)
    {
        Entorno = entorno;
    }

    protected int UsuarioId => Entorno.UsuarioId;

    #region Fechas

    // Hoy en Costa Rica (igual que la lógica de negocio)
    protected static DateOnly Hoy
    {
        get
        {
            TimeZoneInfo zona;
            try { zona = TimeZoneInfo.FindSystemTimeZoneById("America/Costa_Rica"); }
            catch (TimeZoneNotFoundException) { zona = TimeZoneInfo.FindSystemTimeZoneById("Central America Standard Time"); }
            return DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zona));
        }
    }

    /* Cada prueba usa su propia "ventana" de fechas futuras para no chocar con las demás.
       Desde junio de 2027: fuera de las temporadas de la carga inicial (solo aplican fines de semana). */
    protected static DateOnly Ventana(int indice) => new DateOnly(2027, 6, 7).AddDays(indice * 10);

    #endregion

    #region Datos de prueba

    protected static void Exito<T>(Respuesta<T> respuesta)
        => Assert.True(respuesta.Success, $"Se esperaba éxito y falló: {respuesta.Error} ({respuesta.Codigo})");

    protected static void FallaCon<T>(Respuesta<T> respuesta, string codigo)
    {
        Assert.False(respuesta.Success, "Se esperaba que fallara y funcionó.");
        Assert.Equal(codigo, respuesta.Codigo);
    }

    protected async Task<TCliente> CrearClienteAsync(decimal porcentajeDescuento = 0)
    {
        using var alcance = Entorno.NuevoAlcance();
        var documento = Random.Shared.Next(100_000_000, 999_999_999).ToString();

        var respuesta = await alcance.Obtener<IClienteLN>().CrearAsync(new TCliente
        {
            TipoDocumentoId = 1,
            NumeroDocumento = documento,
            Nombres = "Cliente",
            Apellidos = "Prueba " + documento,
            EmailContacto = $"cliente{documento}@pruebas.local",
            PorcentajeDescuento = porcentajeDescuento
        });

        Exito(respuesta);
        return respuesta.Data!;
    }

    protected async Task<int> TipoHabitacionIdAsync(string nombre)
    {
        using var alcance = Entorno.NuevoAlcance();
        return await alcance.Contexto.TiposHabitacions.Where(x => x.Nombre == nombre).Select(x => x.Id).SingleAsync();
    }

    // Primera habitación libre para esas fechas (opcionalmente de un tipo)
    protected async Task<int> HabitacionLibreAsync(DateOnly inicio, DateOnly fin, string? tipo = null, byte adultos = 1)
    {
        using var alcance = Entorno.NuevoAlcance();

        var respuesta = await alcance.Obtener<IDisponibilidadLN>().BuscarAsync(new clsFiltroDisponibilidad
        {
            FechaInicio = inicio,
            FechaFin = fin,
            Adultos = adultos,
            TipoHabitacionId = tipo == null ? null : await TipoHabitacionIdAsync(tipo)
        });

        Exito(respuesta);

        // Para hoy además tiene que estar lista (Disponible): otra prueba pudo dejarla en limpieza
        var ids = respuesta.Data!.Select(x => x.HabitacionId).ToList();
        var listas = await alcance.Contexto.Habitaciones
            .Where(x => ids.Contains(x.Id) && (inicio != Hoy || x.Estado == (byte)EstadoHabitacion.Disponible))
            .Select(x => x.Id)
            .ToListAsync();

        var elegida = ids.FirstOrDefault(listas.Contains);
        Assert.True(elegida != 0, $"No quedó ninguna habitación libre del {inicio} al {fin}.");
        return elegida;
    }

    protected static clsSolicitudReserva Solicitud(int clienteId, int habitacionId, DateOnly inicio, DateOnly fin, byte adultos = 1)
        => new()
        {
            ClienteId = clienteId,
            FechaInicio = inicio,
            FechaFin = fin,
            Habitaciones = new() { new clsHabitacionSolicitada { HabitacionId = habitacionId, Adultos = adultos } }
        };

    protected async Task<TReservacion> CrearReservaAsync(int clienteId, int habitacionId, DateOnly inicio, DateOnly fin)
    {
        using var alcance = Entorno.NuevoAlcance();
        var respuesta = await alcance.Obtener<IReservacionLN>().CrearAsync(Solicitud(clienteId, habitacionId, inicio, fin), UsuarioId);
        Exito(respuesta);
        return respuesta.Data!;
    }

    // Simula el pago que registrará el módulo económico (compañero 3)
    protected async Task PagarAsync(int cuentaId, decimal monto)
    {
        using var alcance = Entorno.NuevoAlcance();
        alcance.Contexto.Pagos.Add(new Pago
        {
            CuentaId = cuentaId,
            Monto = monto,
            MetodoPago = 1,
            Estado = (byte)EstadoPago.Aplicado,
            UsuarioId = UsuarioId,
            ClaveIdempotencia = Guid.NewGuid(),
            FechaPagoUtc = DateTime.UtcNow
        });
        await alcance.Contexto.SaveChangesAsync();
    }

    // Reserva creada, con el anticipo pagado y confirmada
    protected async Task<TReservacion> ReservaConfirmadaAsync(int clienteId, int habitacionId, DateOnly inicio, DateOnly fin)
    {
        var reserva = await CrearReservaAsync(clienteId, habitacionId, inicio, fin);
        await PagarAsync(reserva.CuentaId!.Value, reserva.AnticipoRequerido);

        using var alcance = Entorno.NuevoAlcance();
        var confirmada = await alcance.Obtener<IReservacionLN>().ConfirmarAsync(reserva.Id, UsuarioId);
        Exito(confirmada);
        return confirmada.Data!;
    }

    protected async Task<TReservacion> ObtenerReservaAsync(int reservacionId)
    {
        using var alcance = Entorno.NuevoAlcance();
        var respuesta = await alcance.Obtener<IReservacionLN>().ObtenerAsync(reservacionId);
        Exito(respuesta);
        return respuesta.Data!;
    }

    protected async Task<int> NochesActivasAsync(int habitacionId, DateOnly inicio, DateOnly fin)
    {
        using var alcance = Entorno.NuevoAlcance();
        return await alcance.Contexto.ReservacionNoches
            .CountAsync(x => x.HabitacionId == habitacionId && x.Activa && x.Fecha >= inicio && x.Fecha < fin);
    }

    protected async Task<byte> EstadoHabitacionAsync(int habitacionId)
    {
        using var alcance = Entorno.NuevoAlcance();
        return await alcance.Contexto.Habitaciones.Where(x => x.Id == habitacionId).Select(x => x.Estado).SingleAsync();
    }

    #endregion
}
