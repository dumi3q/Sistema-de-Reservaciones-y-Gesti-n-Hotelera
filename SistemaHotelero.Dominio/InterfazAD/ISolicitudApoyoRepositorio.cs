using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazAD;
/// <summary>Persistencia de catálogos operativos y liberación comprobada de habitaciones.</summary>
public interface ISolicitudApoyoRepositorio
{
    Task<List<HabitacionServicioDto>> HabitacionesAsync(int? usuarioId, bool propias);
    Task<List<PersonalServicioDto>> PersonalAsync();
    Task<Respuesta<HabitacionServicioDto>> LiberarAsync(int solicitudId, int usuarioId, string comentario);
}
