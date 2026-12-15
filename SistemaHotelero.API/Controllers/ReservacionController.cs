using Microsoft.AspNetCore.Authorization;
using SistemaHotelero.API.Controllers.Servicios;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize]
public class ReservacionController(
    IReservacionLN _reservacionLN, IDisponibilidadLN _disponibilidadLN,
    HotelContext db, IAuthorizationService autorizacion) : ControllerBase
{
    // GET api/Reservacion/Listar?clienteId=1&estado=2&desde=2026-12-01&hasta=2026-12-31&codigo=HOT
    [HttpGet("Listar")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Listar([FromQuery] clsFiltroReservacion filtro)
    {
        if (!await PuedeGestionar())
        {
            var clienteId = await ClienteActual();
            if (clienteId is null || (filtro.ClienteId is int solicitado && solicitado != clienteId))
                return Forbid();
            filtro.ClienteId = clienteId;
        }
        return this.Responder(await _reservacionLN.ListarAsync(filtro));
    }

    // Incluye habitaciones, noches, huéspedes, pagado y saldo de la cuenta
    [HttpGet("Obtener/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Obtener(int id)
    {
        if (!await PuedeAcceder(id))
            return Forbid();
        return this.Responder(await _reservacionLN.ObtenerAsync(id));
    }

    [HttpGet("Historial/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Historial(int id)
    {
        if (!await PuedeAcceder(id))
            return Forbid();
        return this.Responder(await _reservacionLN.ListarHistorialAsync(id));
    }

    // Calcula el precio sin guardar nada
    [HttpPost("Cotizar")]
    public async Task<IActionResult> Cotizar([FromBody] clsSolicitudReserva solicitud)
    {
        if (!await PuedeGestionar() && solicitud.ClienteId != await ClienteActual())
            return Forbid();
        return this.Responder(await _disponibilidadLN.CotizarAsync(solicitud));
    }

    /// <summary>Cotiza una edición sin escribir ni liberar noches en la base.</summary>
    [HttpPost("CotizarModificacion/{id:int}")]
    public async Task<IActionResult> CotizarModificacion(int id, [FromBody] clsSolicitudReserva solicitud)
    {
        if (!await PuedeAcceder(id))
            return Forbid();

        var reserva = await _reservacionLN.ObtenerAsync(id);
        if (!reserva.Success)
            return this.Responder(reserva);
        if (reserva.Data!.Estado is not (1 or 2))
            return Conflict(new { mensaje = "Solo se cotizan cambios de reservas pendientes o confirmadas." });

        solicitud.ClienteId = reserva.Data.ClienteId;
        return this.Responder(await _disponibilidadLN.CotizarAsync(solicitud, id));
    }

    // Queda PendientePago; el anticipo se paga en la cuenta que devuelve (CuentaId)
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear([FromBody] clsSolicitudReserva solicitud)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        if (!await PuedeGestionar() && solicitud.ClienteId != await ClienteActual())
            return Forbid();

        return this.Responder(await _reservacionLN.CrearAsync(solicitud, usuarioId.Value));
    }

    // Mismo cuerpo que Crear (el cliente no cambia). Solo antes del check-in.
    [HttpPut("Modificar/{id:int}")]
    public async Task<IActionResult> Modificar(int id, [FromBody] clsSolicitudReserva solicitud)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        if (!await PuedeGestionar()
            && (solicitud.ClienteId != await ClienteActual() || !await PuedeAcceder(id)))
            return Forbid();

        return this.Responder(await _reservacionLN.ModificarAsync(id, solicitud, usuarioId.Value));
    }

    [HttpPost("Confirmar/{id:int}")]
    public async Task<IActionResult> Confirmar(int id)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        if (!await PuedeAcceder(id))
            return Forbid();

        return this.Responder(await _reservacionLN.ConfirmarAsync(id, usuarioId.Value));
    }

    [HttpPost("Cancelar/{id:int}")]
    public async Task<IActionResult> Cancelar(int id, [FromBody] clsCancelacion datos)
    {
        var usuarioId = this.ObtenerUsuarioId();
        if (usuarioId == null)
            return this.SinUsuario();

        if (!await PuedeAcceder(id))
            return Forbid();

        return this.Responder(await _reservacionLN.CancelarAsync(id, datos.Motivo, usuarioId.Value));
    }

    private async Task<bool> PuedeGestionar() =>
        (await autorizacion.AuthorizeAsync(User, null, PermisosHospedaje.Reservaciones)).Succeeded;

    private Task<int?> ClienteActual()
    {
        var id = AccesoOperaciones.ObtenerUsuarioId(User);
        return db.Usuarios.Where(usuario => usuario.Id == id && usuario.Persona.Cliente != null
                && usuario.Persona.Cliente.Activo)
            .Select(usuario => (int?)usuario.Persona.Cliente!.Id)
            .SingleOrDefaultAsync(HttpContext.RequestAborted);
    }

    private async Task<bool> PuedeAcceder(int id)
    {
        if (await PuedeGestionar())
            return true;

        return await ClienteActual() is int clienteId && await db.Reservaciones.AnyAsync(
            reservacion => reservacion.Id == id && reservacion.ClienteId == clienteId,
            HttpContext.RequestAborted);
    }
}
