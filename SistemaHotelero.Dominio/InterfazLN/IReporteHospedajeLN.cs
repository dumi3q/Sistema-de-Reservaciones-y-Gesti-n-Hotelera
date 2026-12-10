using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.Dominio.InterfazLN;

public interface IReporteHospedajeLN
{
    Task<Respuesta<TReporteOcupacion>> OcupacionAsync(clsFiltroReporte filtro);
    Task<Respuesta<TReporteReservaciones>> ReservacionesAsync(clsFiltroReporte filtro);
}
