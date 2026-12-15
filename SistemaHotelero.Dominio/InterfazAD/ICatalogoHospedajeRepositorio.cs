using SistemaHotelero.Dominio.Contratos;

namespace SistemaHotelero.Dominio.InterfazAD;

/// <summary>Lectura del inventario comercial para la capa de negocio.</summary>
public interface ICatalogoHospedajeRepositorio
{
    /// <summary>Obtiene solo edificios y tipos de habitación activos.</summary>
    Task<CatalogoHospedajeDto> ObtenerAsync(CancellationToken cancellationToken);
}
