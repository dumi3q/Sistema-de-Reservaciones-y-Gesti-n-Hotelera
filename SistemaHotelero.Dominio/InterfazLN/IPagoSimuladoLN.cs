using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Valida escenarios académicos y delega la operación idempotente al repositorio.</summary>
public interface IPagoSimuladoLN
{
    Task<Respuesta<ResultadoPagoSimulado>> PagarAsync(int usuarioId, SolicitudPagoSimulado solicitud, CancellationToken ct);
}
