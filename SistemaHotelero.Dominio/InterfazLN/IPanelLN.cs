using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazLN;
/// <summary>Valida el rango de agenda antes de consultar el panel de recepción.</summary>
public interface IPanelLN
{
    Task<Respuesta<PanelResumenDto>> ResumenAsync(DateOnly desde, DateOnly hasta);
}
