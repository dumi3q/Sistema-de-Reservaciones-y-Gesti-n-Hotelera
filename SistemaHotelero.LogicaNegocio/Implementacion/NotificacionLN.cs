using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.LogicaNegocio.Implementacion;
/// <summary>Valida una operación de lectura; la propiedad y los permisos se vuelven a comprobar en SQL.</summary>
public sealed class NotificacionLN(INotificacionRepositorio repositorio) : INotificacionLN
{
    /// <summary>El identificador de usuario procede exclusivamente del JWT del controlador.</summary>
    public Task<Respuesta<BandejaNotificacionesDto>> ListarAsync(int usuarioId, bool personal) => repositorio.ListarAsync(usuarioId, personal);
    /// <summary>Evita escrituras masivas o claves vacías y no acepta una identidad proporcionada por el cliente.</summary>
    public Task<Respuesta<bool>> LeerAsync(int usuarioId, bool personal, IReadOnlyList<string> claves)
    {
        if (claves is null || claves.Count is < 1 or > 100 || claves.Any(c => string.IsNullOrWhiteSpace(c) || c.Length > 120))
            return Task.FromResult(Respuesta<bool>.Fail("Elegí de 1 a 100 avisos válidos.", CodigosRespuesta.Validacion));
        return repositorio.LeerAsync(usuarioId, personal, claves.Distinct().ToList());
    }
}
