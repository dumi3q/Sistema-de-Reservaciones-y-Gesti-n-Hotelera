using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazAD;
/// <summary>Lee actualizaciones propias o de trabajo y persiste su lectura bajo la identidad del servidor.</summary>
public interface INotificacionRepositorio
{
    Task<Respuesta<BandejaNotificacionesDto>> ListarAsync(int usuarioId, bool personal);
    Task<Respuesta<bool>> LeerAsync(int usuarioId, bool personal, IReadOnlyList<string> claves);
}
