using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazLN;
/// <summary>Reglas de las consultas del formulario de servicio y de inspección final de limpieza.</summary>
public interface ISolicitudApoyoLN
{
    Task<List<HabitacionServicioDto>> HabitacionesAsync(int? usuarioId, bool propias);
    Task<List<PersonalServicioDto>> PersonalAsync();
    Task<Respuesta<HabitacionServicioDto>> LiberarAsync(int solicitudId, int usuarioId, string? comentario);
}
