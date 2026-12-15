namespace SistemaHotelero.Dominio.Contratos;
/// <summary>Datos operativos de habitación; excluye huésped, documento y accesos de puerta.</summary>
public sealed record HabitacionServicioDto(int HabitacionId, string Habitacion, string Edificio, byte EstadoHabitacion, bool Ocupada);
/// <summary>Personal activo con permiso real para atender solicitudes.</summary>
public sealed record PersonalServicioDto(int UsuarioId, string Nombre);
