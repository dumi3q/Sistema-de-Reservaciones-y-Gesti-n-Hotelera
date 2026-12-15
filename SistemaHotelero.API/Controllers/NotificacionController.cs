using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.InterfazLN;
namespace SistemaHotelero.API.Controllers;
/// <summary>La bandeja y sus lecturas siempre pertenecen al usuario del token; no acepta otro UsuarioId.</summary>
[ApiController, Authorize, Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class NotificacionController(INotificacionLN servicio) : ControllerBase
{
    /// <summary>Consulta novedades propias o de trabajo con permisos comprobados en el repositorio.</summary>
    [HttpGet("Listar")]
    public async Task<IActionResult> Listar([FromQuery] bool personal = false)
    {
        var id = AccesoOperaciones.ObtenerUsuarioId(User);
        return id is null ? Unauthorized() : this.Responder(await servicio.ListarAsync(id.Value, personal));
    }
    /// <summary>Marca solo versiones consultadas y autorizadas, sin alterar el registro operativo.</summary>
    [HttpPatch("Leer")]
    public async Task<IActionResult> Leer(LecturaSolicitud datos)
    {
        var id = AccesoOperaciones.ObtenerUsuarioId(User);
        return id is null ? Unauthorized() : this.Responder(await servicio.LeerAsync(id.Value, datos.Personal, datos.Claves));
    }
    /// <summary>Operación acotada; el servidor deriva la identidad y valida cada clave.</summary>
    public sealed class LecturaSolicitud
    {
        public bool Personal { get; set; }
        [Required, MinLength(1), MaxLength(100)]
        public string[] Claves { get; set; } = [];
    }
}
