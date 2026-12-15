using SistemaHotelero.Dominio.Contratos;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Consultas de datos necesarias para las estadías propias y la cotización de pedidos.</summary>
public interface IPedidoClienteRepositorio
{
    Task<List<EstadiaPedidoDto>> EstadiasPropiasAsync(int usuarioId, CancellationToken ct);
    Task<List<PrecioPlatilloDto>> PreciosAsync(int[] ids, CancellationToken ct);
    Task<decimal> ImpuestoAsync(DateOnly fecha, CancellationToken ct);
}
