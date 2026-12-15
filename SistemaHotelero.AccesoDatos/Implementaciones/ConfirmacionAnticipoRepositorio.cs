using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazAD;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Confirma la reserva usando la misma transacción de caja, con historial y aviso.</summary>
public sealed class ConfirmacionAnticipoRepositorio(HotelContext contexto) : IConfirmacionAnticipoRepositorio
{
    /// <summary>Lee solo reservas de hospedaje y calcula pagos netos de movimientos aplicados.</summary>
    public Task<AnticipoCuentaDto?> ObtenerAsync(int cuentaId, CancellationToken ct) =>
        contexto.Cuentas.AsNoTracking().Where(c => c.Id == cuentaId && c.Reservacion != null)
            .Select(c => new AnticipoCuentaDto(
                c.Reservacion!.Id, c.Reservacion.Estado, c.Reservacion.AnticipoRequerido,
                (c.Pagos.Where(p => p.Estado == (byte)EstadoPago.Aplicado).Sum(p => (decimal?)p.Monto) ?? 0m)
                    - (c.Pagos.Where(p => p.Estado == (byte)EstadoPago.Aplicado)
                        .SelectMany(p => p.ReversosPagos).Sum(p => (decimal?)p.Monto) ?? 0m),
                c.Reservacion.FechaExpiracionPendienteUtc, c.ClienteId, c.Cliente.Persona.EmailContacto))
            .SingleOrDefaultAsync(ct);

    /// <summary>Guarda junto al pago: si cualquiera de los pasos falla, caja revierte todo.</summary>
    public async Task ConfirmarAsync(AnticipoCuentaDto datos, int usuarioId, DateTime fechaUtc, CancellationToken ct)
    {
        if (contexto.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La confirmación requiere la transacción del pago.");

        var reserva = await contexto.Reservaciones.SingleAsync(r => r.Id == datos.ReservacionId, ct);
        var anterior = reserva.Estado;
        reserva.Estado = (byte)EstadoReservacion.Confirmada;
        reserva.FechaExpiracionPendienteUtc = null;
        contexto.HistorialReservaciones.Add(new HistorialReservacione
        {
            ReservacionId = reserva.Id,
            UsuarioId = usuarioId,
            FechaUtc = fechaUtc,
            EstadoAnterior = anterior,
            EstadoNuevo = reserva.Estado,
            Motivo = $"Anticipo cubierto desde caja: {datos.PagadoNeto:0.00}"
        });
        if (!string.IsNullOrWhiteSpace(datos.EmailContacto))
            contexto.NotificacionesCorreos.Add(new NotificacionesCorreo
            {
                ClienteId = datos.ClienteId,
                ReservacionId = reserva.Id,
                Tipo = (byte)TipoNotificacionCorreo.ReservaConfirmada,
                Destinatario = datos.EmailContacto,
                Estado = (byte)EstadoCorreo.Pendiente,
                FechaCreacionUtc = fechaUtc
            });
        await contexto.SaveChangesAsync(ct);
    }
}
