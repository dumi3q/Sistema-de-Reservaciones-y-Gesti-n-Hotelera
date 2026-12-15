using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Registra pago y confirmación como una sola transacción sobre la reserva propia.</summary>
public interface IPagoSimuladoRepositorio
{
    Task<Respuesta<ResultadoPagoSimulado>> RegistrarAsync(int usuarioId, SolicitudPagoSimulado solicitud,
        string ultimosCuatro, CancellationToken ct);
}
