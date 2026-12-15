namespace SistemaHotelero.Dominio.Entidades;
/// <summary>Conserva la lectura de una versión de actualización para un usuario concreto.</summary>
public sealed class LecturaNotificacion
{
    public int UsuarioId { get; set; }
    public string Clave { get; set; } = string.Empty;
    public DateTime LeidaUtc { get; set; }
}
