using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Persiste los desafíos y controla concurrencia, vencimiento e intentos en SQL.</summary>
public interface IVerificacionCorreoRepositorio
{
    Task<DesafioCorreo?> BuscarAsync(string email, CancellationToken ct);
    Task<Respuesta<bool>> PrepararAsync(int usuarioId, Guid desafio, byte[] hash, DateTime ahora, CancellationToken ct);
    Task<Respuesta<bool>> ConfirmarAsync(int usuarioId, byte[] version, bool coincide, DateTime ahora, CancellationToken ct);
}
