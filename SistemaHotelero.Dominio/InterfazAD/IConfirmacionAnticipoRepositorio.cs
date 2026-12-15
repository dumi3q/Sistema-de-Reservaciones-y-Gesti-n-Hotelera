using SistemaHotelero.Dominio.Contratos;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Acceso a reservas y pagos dentro de la unidad de trabajo económica.</summary>
public interface IConfirmacionAnticipoRepositorio
{
    /// <summary>Consulta los pagos aplicados, descontando sus reversos.</summary>
    Task<AnticipoCuentaDto?> ObtenerAsync(int cuentaId, CancellationToken ct);
    /// <summary>Registra estado, historial y aviso en la transacción que abrió caja.</summary>
    Task ConfirmarAsync(AnticipoCuentaDto datos, int usuarioId, DateTime fechaUtc, CancellationToken ct);
}
