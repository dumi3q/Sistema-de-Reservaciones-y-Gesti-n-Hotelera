using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Reglas compartidas de pedidos de cliente utilizadas por cotizar, crear y editar.</summary>
public interface IPedidoClienteLN
{
    Task<List<EstadiaPedidoDto>> EstadiasPropiasAsync(int usuarioId, CancellationToken ct);
    Task<Respuesta<List<DetallePedido>>> CotizarAsync(IEnumerable<LineaPedidoSolicitud> lineas, DateOnly fecha, CancellationToken ct);
}
