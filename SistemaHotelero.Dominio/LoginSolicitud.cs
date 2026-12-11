using System.ComponentModel.DataAnnotations;

namespace SistemaHotelero.Dominio;

public sealed class LoginSolicitud

{

    [Required]

    [StringLength(150)]

    public string NombreUsuario { get; set; } = string.Empty;

    [Required]

    [StringLength(128)]

    public string Contrasena { get; set; } = string.Empty;

}




