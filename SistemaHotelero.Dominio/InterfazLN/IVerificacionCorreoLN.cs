using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Coordina el código de un solo uso, su envío y la verificación del propietario del correo.</summary>
public interface IVerificacionCorreoLN
{
    Task<Respuesta<EnvioVerificacion>> EnviarAsync(string email, CancellationToken ct);
    Task<Respuesta<bool>> ConfirmarAsync(string email, string codigo, CancellationToken ct);
}
