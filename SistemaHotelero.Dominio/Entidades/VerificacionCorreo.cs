namespace SistemaHotelero.Dominio.Entidades;

/// <summary>Guarda el desafío de correo de una cuenta nueva; nunca conserva el código en texto claro.</summary>
public sealed class VerificacionCorreo
{
    public int UsuarioId { get; set; }
    public string Email { get; set; } = "";
    public Guid Desafio { get; set; } = Guid.NewGuid();
    public byte[]? CodigoHash { get; set; }
    public DateTime? ExpiraUtc { get; set; }
    public DateTime? UltimoEnvioUtc { get; set; }
    public int Intentos { get; set; }
    public bool Verificada { get; set; }
    public DateTime? VerificadaUtc { get; set; }
    public byte[] Version { get; set; } = [];
    public Usuario Usuario { get; set; } = null!;
}
