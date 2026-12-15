namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Resumen actual y agenda programada; no confunde la fecha elegida con una ocupación histórica.</summary>
public sealed record PanelResumenDto(DateTime ConsultadoUtc, DateOnly Hoy, int TotalHabitaciones, int HuespedesAlojados,
    IReadOnlyList<PanelEstadoDto> PorEstado, IReadOnlyList<PanelEdificioDto> Edificios,
    IReadOnlyList<PanelMovimientoDto> Movimientos);

/// <summary>Clasificación operativa que conserva el total del inventario.</summary>
public sealed record PanelEstadoDto(byte Estado, int Cantidad);

/// <summary>Disponibilidad actual por edificio, sin presuponer un número fijo de habitaciones.</summary>
public sealed record PanelEdificioDto(int Id, string Codigo, string Nombre, int Total, int Disponibles);

/// <summary>Entrada o salida programada por habitación; el registro real puede no haberse realizado todavía.</summary>
public sealed record PanelMovimientoDto(int LineaId, int ReservacionId, string CodigoReserva, string Cliente,
    string Habitacion, int Personas, DateOnly Fecha, string Tipo, DateTime? RegistroUtc);
