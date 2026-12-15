using Microsoft.Extensions.Logging;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.LogicaNegocio.Implementacion;
/// <summary>Limita la agenda a 62 días y delega los agregados reales al repositorio.</summary>
public sealed class PanelLN(IPanelRepositorio repositorio, ILogger<PanelLN> logger) : IPanelLN
{
    /// <summary>El resumen es actual; el intervalo solicitado filtra solamente movimientos de la agenda.</summary>
    public async Task<Respuesta<PanelResumenDto>> ResumenAsync(DateOnly desde, DateOnly hasta)
    {
        if (desde == default || desde >= hasta || hasta.DayNumber - desde.DayNumber > 62)
            return Respuesta<PanelResumenDto>.Fail("Elegí una agenda de 1 a 62 días.", CodigosRespuesta.Validacion);
        try { return Respuesta<PanelResumenDto>.Ok(await repositorio.ResumenAsync(desde, hasta)); }
        catch (Exception error)
        {
            logger.LogError(error, "No se pudo consultar el panel de recepción.");
            return Respuesta<PanelResumenDto>.Fail("No se pudo actualizar el panel. Volvé a consultar.", CodigosRespuesta.Error);
        }
    }
}
