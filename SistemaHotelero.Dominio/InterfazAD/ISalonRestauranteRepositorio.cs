using SistemaHotelero.Dominio.Contratos;
namespace SistemaHotelero.Dominio.InterfazAD;
/// <summary>Consultas de inventario y servicio de mesas consumidas por la lógica del salón.</summary>
public interface ISalonRestauranteRepositorio
{
    Task<List<MesaDisponibleDto>> DisponiblesAsync(DateTime inicio, DateTime fin, byte personas, CancellationToken ct);
    Task<SalonDatos> LeerSalonAsync(DateTime ahora, CancellationToken ct);
}
