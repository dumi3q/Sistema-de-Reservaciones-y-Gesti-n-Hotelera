using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.Dominio.InterfazLN;
/// <summary>Valida ventanas de reserva y deriva estados operativos sin mantener colores en SQL.</summary>
public interface ISalonRestauranteLN
{
    Task<Respuesta<List<MesaDisponibleDto>>> DisponiblesAsync(DateTime inicio, DateTime fin, byte personas, CancellationToken ct);
    Task<List<MesaSalonDto>> MapaAsync(CancellationToken ct);
}
