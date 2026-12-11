using Microsoft.AspNetCore.Authorization;
using SistemaHotelero.API.Controllers.Servicios;
using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize]
public class SolicitudController : ControllerBase
{
    private readonly ISolicitudServicioLN _solicitudLN;

    public SolicitudController(ISolicitudServicioLN solicitudLN)
    {
        _solicitudLN = solicitudLN;
    }

    [HttpGet("Tipos")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Tipos()
        => this.Responder(await _solicitudLN.ListarTiposAsync());

    #region Personal (recepción / supervisor)

    // GET api/Solicitud/Listar?estado=1&area=2&prioridad=3&habitacionId=5&soloAbiertas=true
    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpGet("Listar")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Listar([FromQuery] clsFiltroSolicitud filtro)
        => this.Responder(await _solicitudLN.ListarAsync(filtro));

    // Incluye el historial de cambios
    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpGet("Obtener/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Obtener(int id)
        => this.Responder(await _solicitudLN.ObtenerAsync(id));

    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear([FromBody] clsNuevaSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CrearPorPersonalAsync(datos, usuarioId.Value));
    }

    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpPatch("Asignar/{id:int}")]
    public async Task<IActionResult> Asignar(int id, [FromBody] clsAsignacionSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.AsignarAsync(id, datos, usuarioId.Value));
    }

    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpPatch("Cancelar/{id:int}")]
    public async Task<IActionResult> Cancelar(int id, [FromBody] clsComentarioSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CancelarAsync(id, datos.Comentario, usuarioId.Value, esPersonal: true));
    }

    #endregion

    #region Personal asignado (limpieza / mantenimiento)

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpGet("Asignadas")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Asignadas()
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.ListarAsignadasAsync(usuarioId.Value));
    }

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpPatch("Iniciar/{id:int}")]
    public async Task<IActionResult> Iniciar(int id)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.IniciarAsync(id, usuarioId.Value));
    }

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpPatch("Completar/{id:int}")]
    public async Task<IActionResult> Completar(int id, [FromBody] clsComentarioSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CompletarAsync(id, datos.Comentario, usuarioId.Value));
    }

    #endregion

    #region Huésped (app móvil)

    [HttpGet("Propias")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Propias()
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.ListarPropiasAsync(usuarioId.Value));
    }

    [HttpPost("Propias/Crear")]
    public async Task<IActionResult> CrearPropia([FromBody] clsNuevaSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CrearPropiaAsync(datos, usuarioId.Value));
    }

    [HttpPatch("Propias/Cancelar/{id:int}")]
    public async Task<IActionResult> CancelarPropia(int id, [FromBody] clsComentarioSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CancelarAsync(id, datos.Comentario, usuarioId.Value, esPersonal: false));
    }

    #endregion
}
