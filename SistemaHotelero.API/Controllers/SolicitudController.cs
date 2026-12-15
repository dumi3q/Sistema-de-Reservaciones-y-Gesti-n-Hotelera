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
    private readonly ISolicitudApoyoLN _apoyo;

    public SolicitudController(ISolicitudServicioLN solicitudLN, ISolicitudApoyoLN apoyo)
    {
        _solicitudLN = solicitudLN;
        _apoyo = apoyo;
    }

    [HttpGet("Tipos")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Tipos()
        => this.Responder(await _solicitudLN.ListarTiposAsync());

    /// <summary>Ofrece al huésped únicamente las habitaciones de sus estadías activas.</summary>
    [HttpGet("HabitacionesPropias")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> HabitacionesPropias()
    {
        var usuario = this.ObtenerUsuarioId();
        return usuario is null ? this.SinUsuario() : Ok(await _apoyo.HabitacionesAsync(usuario.Value, true));
    }

    /// <summary>Entrega un catálogo mínimo para que recepción registre trabajos sin exponer datos de huéspedes.</summary>
    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpGet("Habitaciones")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Habitaciones()
        => Ok(await _apoyo.HabitacionesAsync(null, false));

    /// <summary>Lista solamente personal activo con permiso para atender solicitudes.</summary>
    [Authorize(Policy = PermisosHospedaje.Solicitudes)]
    [HttpGet("Personal")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Personal()
        => Ok(await _apoyo.PersonalAsync());

    /// <summary>Restringe las habitaciones del trabajador a aquellas con trabajos asignados abiertos.</summary>
    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpGet("MisHabitaciones")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> MisHabitaciones()
    {
        var usuario = this.ObtenerUsuarioId();
        return usuario is null ? this.SinUsuario() : Ok(await _apoyo.HabitacionesAsync(usuario.Value, false));
    }

    /// <summary>Permite revisar una solicitud propia sin conceder acceso al listado del supervisor.</summary>
    [HttpGet("Propias/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> DetallePropio(int id) => DetalleRestringido(id, false);

    /// <summary>Permite al trabajador consultar únicamente el detalle de sus asignaciones.</summary>
    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpGet("Asignadas/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> DetalleAsignado(int id) => DetalleRestringido(id, true);

    /// <summary>Oculta incluso la existencia de solicitudes pertenecientes a otra persona.</summary>
    private async Task<IActionResult> DetalleRestringido(int id, bool asignada)
    {
        var usuario = this.ObtenerUsuarioId();
        if (usuario is null) return this.SinUsuario();
        var respuesta = await _solicitudLN.ObtenerAsync(id);
        if (!respuesta.Success) return this.Responder(respuesta);
        if (respuesta.Data is null || (asignada ? respuesta.Data.AsignadoAUsuarioId : respuesta.Data.SolicitadoPorUsuarioId) != usuario.Value)
            return NotFound();
        return this.Responder(respuesta);
    }

    /// <summary>Confirma una inspección después de completar la limpieza; el repositorio valida ocupación y bloqueos.</summary>
    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpPatch("LiberarHabitacion/{id:int}")]
    public async Task<IActionResult> LiberarHabitacion(int id, [FromBody] clsComentarioSolicitud datos)
    {
        var usuario = this.ObtenerUsuarioId();
        return usuario is null ? this.SinUsuario() : this.Responder(
            await _apoyo.LiberarAsync(id, usuario.Value, datos.Comentario));
    }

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

        return this.Responder(await _solicitudLN.CancelarAsync(id, datos.Comentario, usuarioId.Value, esPersonal: true, versionEsperada: datos.VersionEsperada));
    }

    #endregion

    #region Personal asignado (limpieza / mantenimiento)

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpGet("Asignadas")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Asignadas([FromQuery] bool incluirCerradas = false)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.ListarAsignadasAsync(usuarioId.Value, incluirCerradas));
    }

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpPatch("Iniciar/{id:int}")]
    public async Task<IActionResult> Iniciar(int id, [FromQuery, System.ComponentModel.DataAnnotations.StringLength(32)] string? versionEsperada = null)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.IniciarAsync(id, usuarioId.Value, versionEsperada));
    }

    [Authorize(Policy = PermisosHospedaje.AtenderSolicitudes)]
    [HttpPatch("Completar/{id:int}")]
    public async Task<IActionResult> Completar(int id, [FromBody] clsComentarioSolicitud datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        return this.Responder(await _solicitudLN.CompletarAsync(id, datos.Comentario, usuarioId.Value, datos.VersionEsperada));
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

        return this.Responder(await _solicitudLN.CancelarAsync(id, datos.Comentario, usuarioId.Value, esPersonal: false, versionEsperada: datos.VersionEsperada));
    }

    #endregion
}
