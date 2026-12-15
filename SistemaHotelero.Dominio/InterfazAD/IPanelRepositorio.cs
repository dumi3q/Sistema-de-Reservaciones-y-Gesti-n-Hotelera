using SistemaHotelero.Dominio.Contratos;
namespace SistemaHotelero.Dominio.InterfazAD;
/// <summary>Consulta agregados actuales y agenda de recepción sin modificar reservas ni estadías.</summary>
public interface IPanelRepositorio
{
    Task<PanelResumenDto> ResumenAsync(DateOnly desde, DateOnly hasta);
}
