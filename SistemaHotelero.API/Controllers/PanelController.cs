using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.InterfazLN;
namespace SistemaHotelero.API.Controllers;

/// <summary>El panel con nombres de huéspedes requiere el mismo permiso que la operación de estadías.</summary>
[ApiController, Route("api/[controller]"), Authorize(Policy = PermisosHospedaje.Estadias)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class PanelController(IPanelLN panel) : ControllerBase
{
    /// <summary>Devuelve inventario actual y movimientos del rango solicitado, con extremo final exclusivo.</summary>
    [HttpGet("Resumen")]
    public async Task<IActionResult> Resumen([FromQuery] DateOnly desde, [FromQuery] DateOnly hasta)
        => this.Responder(await panel.ResumenAsync(desde, hasta));
}
