namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Información interna para comprobar un anticipo dentro de la transacción del pago.</summary>
public sealed record AnticipoCuentaDto(
    int ReservacionId, byte Estado, decimal AnticipoRequerido, decimal PagadoNeto,
    DateTime? FechaLimiteUtc, int ClienteId, string? EmailContacto);
