using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazLN;
/// <summary>Controla el tamaño y validez de las marcas de lectura antes de delegar al repositorio.</summary>
public interface INotificacionLN
{
    Task<Respuesta<BandejaNotificacionesDto>> ListarAsync(int usuarioId, bool personal);
    Task<Respuesta<bool>> LeerAsync(int usuarioId, bool personal, IReadOnlyList<string> claves);
}
