namespace SistemaHotelero.Dominio.Clases;

// api/Reporte/Ocupacion y api/Reporte/Reservaciones. Intervalo [Desde, Hasta).
public class clsFiltroReporte
{
    public DateOnly Desde { get; set; }
    public DateOnly Hasta { get; set; }
    public int? EdificioId { get; set; }
    public int? TipoHabitacionId { get; set; }
}
