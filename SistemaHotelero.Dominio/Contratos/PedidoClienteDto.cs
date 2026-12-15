using System.ComponentModel.DataAnnotations;

namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Habitación activa del titular con la cuenta de hospedaje que admite pedidos.</summary>
public sealed record EstadiaPedidoDto(int EstadiaId, int ClienteId, int CuentaId, string Habitacion, string Edificio);
/// <summary>Datos de precio leídos por el repositorio; la lógica aplica impuestos por línea.</summary>
public sealed record PrecioPlatilloDto(int Id, decimal Precio);
/// <summary>Una solicitud de platillo contiene cantidades e instrucciones, nunca precios del navegador.</summary>
public class LineaPedidoSolicitud
{
    [Range(1, int.MaxValue)] public int PlatilloId { get; set; }
    [Range(1, 99)] public short Cantidad { get; set; }
    [StringLength(300)] public string? Instrucciones { get; set; }
}
