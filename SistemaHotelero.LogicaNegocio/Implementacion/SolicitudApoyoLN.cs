using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.LogicaNegocio.Implementacion;
/// <summary>Valida la inspección explícita y delega las consultas autorizadas al repositorio.</summary>
public sealed class SolicitudApoyoLN(ISolicitudApoyoRepositorio repositorio) : ISolicitudApoyoLN
{
    /// <summary>El controlador elige catálogo supervisor, destinos propios o habitaciones con tareas asignadas.</summary>
    public Task<List<HabitacionServicioDto>> HabitacionesAsync(int? usuarioId, bool propias) => repositorio.HabitacionesAsync(usuarioId, propias);
    /// <summary>Obtiene únicamente personal que puede atender trabajo, sin revelar credenciales o roles completos.</summary>
    public Task<List<PersonalServicioDto>> PersonalAsync() => repositorio.PersonalAsync();
    /// <summary>Completar una tarea no libera automáticamente una habitación; se exige inspección y comentario.</summary>
    public Task<Respuesta<HabitacionServicioDto>> LiberarAsync(int solicitudId, int usuarioId, string? comentario)
    {
        var motivo = comentario?.Trim() ?? "";
        return motivo.Length is < 10 or > 300
         ? Task.FromResult(Respuesta<HabitacionServicioDto>.Fail("Describí la limpieza y revisión realizadas (10 a 300 caracteres).", CodigosRespuesta.Validacion))
         : repositorio.LiberarAsync(solicitudId, usuarioId, motivo);
    }
}
