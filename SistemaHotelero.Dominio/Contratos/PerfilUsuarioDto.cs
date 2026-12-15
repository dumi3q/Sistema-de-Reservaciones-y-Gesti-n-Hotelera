namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Datos propios del usuario conectado. Nunca incluye contraseñas ni tokens.</summary>
public sealed class PerfilUsuarioDto
{
    public int Id { get; init; }
    public string NombreUsuario { get; init; } = "";
    public string Email { get; init; } = "";
    public string Nombres { get; init; } = "";
    public string Apellidos { get; init; } = "";
    public string? EmailContacto { get; init; }
    public string? Telefono { get; init; }
    public string? Nacionalidad { get; init; }
    public DateOnly? FechaNacimiento { get; init; }
    public byte? TipoDocumentoId { get; init; }
    public string? NumeroDocumento { get; init; }
    public string? Preferencias { get; init; }
    public int? ClienteId { get; init; }
    public int? CuentaConsumoId { get; init; }
    public string[] Roles { get; init; } = [];
    public string[] Permisos { get; init; } = [];
}
