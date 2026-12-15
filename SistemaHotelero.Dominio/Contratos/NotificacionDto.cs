namespace SistemaHotelero.Dominio.Contratos;
/// <summary>Actualización real de un registro; no incluye direcciones de correo, códigos de puerta o enlaces arbitrarios.</summary>
public sealed record NotificacionDto(string Clave, string Categoria, int ReferenciaId, string Titulo, string Detalle, DateTime FechaUtc, bool Leida);
/// <summary>Bandeja acotada a las 100 actualizaciones más recientes del ámbito autorizado.</summary>
public sealed record BandejaNotificacionesDto(DateTime ConsultadoUtc, IReadOnlyList<NotificacionDto> Notificaciones);
