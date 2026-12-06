using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ReservacionMesaController : ControllerBase
{
    private const byte EstadoInicial = 1;
    private const byte EstadoCancelada = 3;
    private readonly HotelContext _contexto;

    public ReservacionMesaController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        [FromBody] CrearReservacionMesaSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))
            return Unauthorized();

        var ahora = DateTime.UtcNow;
        var inicio = TruncarASegundos(solicitud.FechaInicioUtc.GetValueOrDefault().UtcDateTime);
        var fin = TruncarASegundos(solicitud.FechaFinUtc.GetValueOrDefault().UtcDateTime);

        if (inicio < ahora || fin <= inicio)
        {
            return BadRequest(new
            {
                mensaje = "La entrada debe ser futura y la salida debe ser posterior a la entrada."
            });
        }

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var usuario = await _contexto.Usuarios
                .Where(item => item.Id == usuarioId
                    && item.Activo
                    && (item.BloqueadoHastaUtc == null || item.BloqueadoHastaUtc <= ahora))
                .Select(item => new
                {
                    item.PersonaId,
                    EsAdministrador = item.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador")
                })
                .SingleOrDefaultAsync(cancellationToken);

            if (usuario is null)
                return Forbid();

            var clienteValido = await _contexto.Clientes.AnyAsync(
                cliente => cliente.Id == solicitud.ClienteId
                    && cliente.Activo
                    && (usuario.EsAdministrador || cliente.PersonaId == usuario.PersonaId),
                cancellationToken);

            if (!clienteValido)
                return NotFound(new { mensaje = "No se encontró un cliente activo para esta reservación." });

            var mesa = await _contexto.Mesas
                .AsNoTracking()
                .SingleOrDefaultAsync(item => item.Id == solicitud.MesaId && item.Activo, cancellationToken);

            if (mesa is null)
                return NotFound(new { mensaje = "No se encontró una mesa activa con ese ID." });

            if (solicitud.CantidadPersonas > mesa.Capacidad)
                return BadRequest(new { mensaje = "La cantidad de personas supera la capacidad de la mesa." });

            var horarioOcupado = await _contexto.ReservacionesMesas.AnyAsync(
                reserva => reserva.MesaId == mesa.Id
                    && reserva.Estado != EstadoCancelada
                    && reserva.FechaInicioUtc < fin
                    && reserva.FechaFinUtc > inicio,
                cancellationToken);

            if (horarioOcupado)
                return Conflict(new { mensaje = "La mesa ya tiene una reservación que coincide con ese horario." });

            var nueva = new ReservacionesMesa
            {
                MesaId = mesa.Id,
                ClienteId = solicitud.ClienteId,
                FechaInicioUtc = inicio,
                FechaFinUtc = fin,
                CantidadPersonas = solicitud.CantidadPersonas,
                Observaciones = solicitud.Observaciones?.Trim(),
                Estado = EstadoInicial
            };

            _contexto.ReservacionesMesas.Add(nueva);
            await _contexto.SaveChangesAsync(cancellationToken);

            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "ReservacionMesa", nueva.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(StatusCodes.Status201Created, new
            {
                reservacionMesaId = nueva.Id,
                nueva.MesaId,
                nueva.ClienteId,
                nueva.FechaInicioUtc,
                nueva.FechaFinUtc,
                nueva.CantidadPersonas,
                nueva.Estado
            });
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra reservación simultánea. Volvé a consultar el horario." });
        }
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(
        CancellationToken cancellationToken,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamanoPagina = 20)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();

        var reservaciones = await _contexto.ReservacionesMesas.AsNoTracking()
            .Where(reserva => actor.EsAdministrador || reserva.Cliente.PersonaId == actor.PersonaId)
            .OrderByDescending(reserva => reserva.FechaInicioUtc)
            .ThenByDescending(reserva => reserva.Id)
            .Skip((pagina - 1) * tamanoPagina)
            .Take(tamanoPagina)
            .Select(reserva => new
            {
                reservacionMesaId = reserva.Id,
                reserva.MesaId,
                Mesa = reserva.Mesa.Numero,
                reserva.ClienteId,
                reserva.FechaInicioUtc,
                reserva.FechaFinUtc,
                reserva.CantidadPersonas,
                reserva.Estado
            })
            .ToListAsync(cancellationToken);

        return Ok(reservaciones);
    }

    [HttpPatch("Cancelar/{id:int}")]
    public async Task<IActionResult> Cancelar(int id, CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
            if (actor is null)
                return Forbid();

            var reserva = await _contexto.ReservacionesMesas.SingleOrDefaultAsync(
                item => item.Id == id
                    && (actor.EsAdministrador || item.Cliente.PersonaId == actor.PersonaId),
                cancellationToken);

            if (reserva is null)
                return NotFound(new { mensaje = "No se encontró la reservación." });

            if (reserva.Estado == EstadoCancelada)
                return NoContent();

            if (reserva.Estado != EstadoInicial || reserva.FechaInicioUtc <= DateTime.UtcNow
                || await _contexto.PedidosRestaurantes.AnyAsync(
                    pedido => pedido.ReservacionMesaId == id, cancellationToken))
                return Conflict(new { mensaje = "Solo se pueden cancelar reservas futuras sin pedidos asociados." });

            reserva.Estado = EstadoCancelada;
            AuditoriaServicio.RegistrarExito(_contexto, User, "CANCELAR", "ReservacionMesa", reserva.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return NoContent();
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a consultar la reserva." });
        }
    }

    private static DateTime TruncarASegundos(DateTime fecha)
    {
        return fecha.AddTicks(-(fecha.Ticks % TimeSpan.TicksPerSecond));
    }

    public sealed class CrearReservacionMesaSolicitud
    {
        [Range(1, int.MaxValue)]
        public int MesaId { get; set; }

        [Range(1, int.MaxValue)]
        public int ClienteId { get; set; }

        [Required]
        public DateTimeOffset? FechaInicioUtc { get; set; }

        [Required]
        public DateTimeOffset? FechaFinUtc { get; set; }

        [Range(1, 255)]
        public byte CantidadPersonas { get; set; }

        [StringLength(500)]
        public string? Observaciones { get; set; }
    }
}
