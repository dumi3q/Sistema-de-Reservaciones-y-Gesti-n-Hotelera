namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Política de confirmación al registrar un pago desde caja.</summary>
public interface IConfirmacionAnticipoLN
{
    /// <summary>Confirma solo si el anticipo está cubierto antes del vencimiento.</summary>
    Task IntentarAsync(int cuentaId, int usuarioId, DateTime fechaPagoUtc, CancellationToken ct);
}
