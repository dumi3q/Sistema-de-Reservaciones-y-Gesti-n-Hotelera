using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Casos de uso del perfil; el controlador proporciona el identificador validado del token.</summary>
public interface IPerfilLN
{
    Task<Respuesta<PerfilUsuarioDto>> ObtenerAsync(int usuarioId, CancellationToken cancellationToken);
    Task<Respuesta<PerfilUsuarioDto>> ActualizarAsync(int usuarioId, ActualizarPerfilSolicitud datos, CancellationToken cancellationToken);
}
