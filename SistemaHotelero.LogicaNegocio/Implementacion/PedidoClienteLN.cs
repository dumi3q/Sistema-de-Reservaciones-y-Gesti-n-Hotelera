using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Calcula precios e impuestos; el repositorio aporta datos y el controlador conserva la transacción de escritura.</summary>
public sealed class PedidoClienteLN(IPedidoClienteRepositorio repositorio) : IPedidoClienteLN
{
    /// <summary>Consulta destinos propios sin exponer códigos de puerta ni habitaciones de otros clientes.</summary>
    public Task<List<EstadiaPedidoDto>> EstadiasPropiasAsync(int usuarioId, CancellationToken ct) => repositorio.EstadiasPropiasAsync(usuarioId, ct);

    /// <summary>Recalcula cada línea en el servidor y rechaza carritos vacíos, duplicados o no disponibles.</summary>
    public async Task<Respuesta<List<DetallePedido>>> CotizarAsync(IEnumerable<LineaPedidoSolicitud> lineas, DateOnly fecha, CancellationToken ct)
    {
        var solicitud = lineas.ToList();
        if (solicitud.Count is < 1 or > 100 || solicitud.Any(l => l is null || l.PlatilloId < 1 || l.Cantidad is < 1 or > 99 || l.Instrucciones?.Length > 300))
            return Invalido("Revisá los platillos, cantidades e instrucciones del pedido.");
        var ids = solicitud.Select(l => l.PlatilloId).Distinct().ToArray();
        if (ids.Length != solicitud.Count) return Invalido("Agrupá las cantidades de cada platillo en una sola línea.");
        var precios = (await repositorio.PreciosAsync(ids, ct)).ToDictionary(p => p.Id, p => p.Precio);
        if (precios.Count != ids.Length) return Invalido("Hay platillos que ya no están disponibles. Actualizá el menú.");
        var impuesto = await repositorio.ImpuestoAsync(fecha, ct);
        var resultado = solicitud.Select(l =>
        {
            var subtotal = precios[l.PlatilloId] * l.Cantidad;
            var impuestos = Math.Round(subtotal * impuesto / 100m, 2, MidpointRounding.AwayFromZero);
            return new DetallePedido
            {
                PlatilloId = l.PlatilloId,
                Cantidad = l.Cantidad,
                PrecioUnitario = precios[l.PlatilloId],
                Subtotal = subtotal,
                Impuestos = impuestos,
                Total = subtotal + impuestos,
                Instrucciones = l.Instrucciones?.Trim()
            };
        }).ToList();
        if (resultado.Sum(l => l.Total) > 9999999999999999.99m) return Invalido("El total supera el monto permitido.");
        return Respuesta<List<DetallePedido>>.Ok(resultado);
    }
    /// <summary>Mantiene el formato de validación común de la solución.</summary>
    private static Respuesta<List<DetallePedido>> Invalido(string mensaje) => Respuesta<List<DetallePedido>>.Fail(mensaje, CodigosRespuesta.Validacion);
}
