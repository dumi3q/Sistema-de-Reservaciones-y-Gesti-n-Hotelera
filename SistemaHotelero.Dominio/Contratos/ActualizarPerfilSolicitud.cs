using System.ComponentModel.DataAnnotations;

namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Campos editables del perfil propio; excluye identidad, roles, descuentos y estado de la cuenta.</summary>
public sealed class ActualizarPerfilSolicitud
{
    [Required, StringLength(100)]
    public string Nombres { get; set; } = "";

    [Required, StringLength(100)]
    public string Apellidos { get; set; } = "";

    [EmailAddress, StringLength(150)]
    public string? EmailContacto { get; set; }

    [StringLength(30)]
    public string? Telefono { get; set; }

    [StringLength(60)]
    public string? Nacionalidad { get; set; }

    public DateOnly? FechaNacimiento { get; set; }
    public byte? TipoDocumentoId { get; set; }

    [StringLength(30)]
    public string? NumeroDocumento { get; set; }

    [StringLength(500)]
    public string? Preferencias { get; set; }
}
