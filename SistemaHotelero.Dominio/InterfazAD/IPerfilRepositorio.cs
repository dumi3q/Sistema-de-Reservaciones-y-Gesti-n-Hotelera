using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Contrato de persistencia del perfil propio consumido por la lógica de negocio.</summary>
public interface IPerfilRepositorio
{
    Task<PerfilUsuarioDto?> ObtenerAsync(int usuarioId, CancellationToken cancellationToken);
    Task<bool> ExisteTipoDocumentoAsync(byte id, CancellationToken cancellationToken);
    Task<Respuesta<PerfilUsuarioDto>> ActualizarAsync(int usuarioId, ActualizarPerfilSolicitud datos, CancellationToken cancellationToken);
}
