namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Solo recibe un alias de tarjeta ficticia; no acepta PAN, vencimiento, titular o CVV.</summary>
public sealed record SolicitudPagoSimulado(int ReservacionId, Guid ClaveIdempotencia, string TarjetaPrueba, string Alcance);

/// <summary>Resultado contable de una demostración explícita, nunca una aprobación bancaria.</summary>
public sealed record ResultadoPagoSimulado(int PagoId, int CuentaId, decimal Monto, byte EstadoReserva,
    bool Reutilizado, bool Simulado = true);
