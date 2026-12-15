using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/* Flujo: Pendiente -> Asignada -> EnProceso -> Completada. Cancelada desde Pendiente o Asignada
   (el personal también desde EnProceso). Cada cambio queda en HistorialSolicitudes. */
public interface ISolicitudServicioLN
{
    Task<Respuesta<IEnumerable<TTipoSolicitud>>> ListarTiposAsync();

    // Personal (Solicitudes.Gestionar)
    Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarAsync(clsFiltroSolicitud filtro);
    Task<Respuesta<TSolicitudServicio>> ObtenerAsync(int solicitudId);
    Task<Respuesta<TSolicitudServicio>> CrearPorPersonalAsync(clsNuevaSolicitud datos, int usuarioId);
    Task<Respuesta<TSolicitudServicio>> AsignarAsync(int solicitudId, clsAsignacionSolicitud datos, int usuarioId);

    // Personal asignado (Solicitudes.Atender): solo sobre las suyas
    Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarAsignadasAsync(int usuarioId, bool incluirCerradas = false);
    Task<Respuesta<TSolicitudServicio>> IniciarAsync(int solicitudId, int usuarioId, string? versionEsperada = null);
    Task<Respuesta<TSolicitudServicio>> CompletarAsync(int solicitudId, string? comentario, int usuarioId, string? versionEsperada = null);

    // Huésped (Solicitudes.Propias): solo con estadía activa en esa habitación
    Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarPropiasAsync(int usuarioId);
    Task<Respuesta<TSolicitudServicio>> CrearPropiaAsync(clsNuevaSolicitud datos, int usuarioId);

    // esPersonal = false: solo el que la pidió y solo si está Pendiente o Asignada
    Task<Respuesta<TSolicitudServicio>> CancelarAsync(int solicitudId, string? motivo, int usuarioId, bool esPersonal, string? versionEsperada = null);
}
