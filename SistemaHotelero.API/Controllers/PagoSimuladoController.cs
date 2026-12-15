using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers;

/// <summary>Expone únicamente una simulación académica habilitada explícitamente por el servidor.</summary>
[ApiController, Route("api/PagoSimulado"), Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class PagoSimuladoController(IPagoSimuladoLN servicio, IConfiguration config) : ControllerBase
{
    [HttpGet("Configuracion"), AllowAnonymous]
    public IActionResult Configuracion() => Ok(new { habilitado = config.GetValue("Pagos:SimulacionHabilitada", false), simulado = true });

    /// <summary>El cliente solo elige escenario y alcance; nunca envía el importe o datos reales de tarjeta.</summary>
    [HttpPost("Pagar")]
    public async Task<IActionResult> Pagar(PagoSolicitud solicitud, CancellationToken ct)
    {
        if (!config.GetValue("Pagos:SimulacionHabilitada", false))
            return StatusCode(503, new { mensaje = "La simulación de pagos no está habilitada." });
        var id = this.ObtenerUsuarioId();
        if (id is null) return this.SinUsuario();
        var result = await servicio.PagarAsync(id.Value, new(solicitud.ReservacionId,
            solicitud.ClaveIdempotencia, solicitud.TarjetaPrueba, solicitud.Alcance), ct);
        if (result.Codigo == "PAGO_RECHAZADO") return StatusCode(402, result);
        return this.Responder(result);
    }

    public sealed record PagoSolicitud(
        [Range(1, int.MaxValue)] int ReservacionId,
        Guid ClaveIdempotencia,
        [Required, StringLength(32)] string TarjetaPrueba,
        [Required, RegularExpression("^(anticipo|total)$")] string Alcance);
}
