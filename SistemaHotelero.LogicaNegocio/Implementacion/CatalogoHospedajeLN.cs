using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Coordina la lectura pública mediante el repositorio, sin exponer entidades de EF.</summary>
public sealed class CatalogoHospedajeLN(ICatalogoHospedajeRepositorio repositorio) : ICatalogoHospedajeLN
{
    /// <summary>Devuelve el sobre de respuesta común a los módulos de hospedaje.</summary>
    public async Task<Respuesta<CatalogoHospedajeDto>> ObtenerAsync(CancellationToken cancellationToken) =>
        Respuesta<CatalogoHospedajeDto>.Ok(await repositorio.ObtenerAsync(cancellationToken));
}
