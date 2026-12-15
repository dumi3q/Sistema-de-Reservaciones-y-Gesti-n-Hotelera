using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Caso de uso de consulta pública del catálogo hotelero.</summary>
public interface ICatalogoHospedajeLN
{
    /// <summary>Entrega características; la disponibilidad se consulta por fechas por separado.</summary>
    Task<Respuesta<CatalogoHospedajeDto>> ObtenerAsync(CancellationToken cancellationToken);
}
