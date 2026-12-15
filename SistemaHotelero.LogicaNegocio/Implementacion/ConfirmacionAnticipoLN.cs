using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Aplica las condiciones del anticipo sin abrir una segunda transacción.</summary>
public sealed class ConfirmacionAnticipoLN(IConfirmacionAnticipoRepositorio repositorio) : IConfirmacionAnticipoLN
{
    /// <summary>Delegada por caja después de insertar el pago y antes de confirmar la transacción.</summary>
    public async Task IntentarAsync(int cuentaId, int usuarioId, DateTime fechaPagoUtc, CancellationToken ct)
    {
        var datos = await repositorio.ObtenerAsync(cuentaId, ct);
        if (datos is null || datos.Estado != (byte)EstadoReservacion.PendientePago
            || datos.PagadoNeto < datos.AnticipoRequerido
            || datos.FechaLimiteUtc < fechaPagoUtc)
            return;

        await repositorio.ConfirmarAsync(datos, usuarioId, fechaPagoUtc, ct);
    }
}
