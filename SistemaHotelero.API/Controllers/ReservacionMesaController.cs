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
/// <summary>Gestiona reservas propias y visitas del salón con autorización y transacciones serializables.</summary>
    public class ReservacionMesaController : ControllerBase
{
    private const byte EstadoInicial = 1;
    private const byte EstadoCancelada = 3;
    private readonly HotelContext _contexto;

    /// <summary>Recibe el contexto que participa en las validaciones y escrituras de la visita.</summary>
    public ReservacionMesaController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    /// <summary>Valida capacidad y solapamiento y registra una reserva futura para el cliente autorizado.</summary>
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
        if (inicio < ahora || fin <= inicio || fin - inicio > TimeSpan.FromHours(12))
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
                    && (reserva.Estado == 1 || reserva.Estado == 2)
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

    /// <summary>Consulta agenda del personal o historial propio; nunca expone reservas ajenas a un huésped.</summary>
    [HttpGet("Listar")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Listar(
        CancellationToken cancellationToken,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamanoPagina = 20,
        [FromQuery] bool propios = false, [FromQuery] DateTimeOffset? desde = null, [FromQuery] DateTimeOffset? hasta = null)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();
        var reservaciones = await _contexto.ReservacionesMesas.AsNoTracking()
            .Where(reserva => ((!propios && (actor.EsAdministrador || actor.GestionaPedidos)) || reserva.Cliente.PersonaId == actor.PersonaId)
                && (desde == null || reserva.FechaFinUtc > desde.Value.UtcDateTime)
                && (hasta == null || reserva.FechaInicioUtc < hasta.Value.UtcDateTime))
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
                ClienteNombre = reserva.Cliente.Persona.Nombres + " " + reserva.Cliente.Persona.Apellidos,
                reserva.Observaciones,
                reserva.FechaInicioUtc,
                reserva.FechaFinUtc,
                reserva.CantidadPersonas,
                reserva.Estado
            })
            .ToListAsync(cancellationToken);
        return Ok(reservaciones);
    }

    /// <summary>Cancela una reserva futura sin pedidos y conserva la operación en auditoría.</summary>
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
                    && (actor.EsAdministrador || actor.GestionaPedidos || item.Cliente.PersonaId == actor.PersonaId),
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

    /// <summary>Registra la llegada o finaliza una visita dentro de una transacción; no modifica pedidos automáticamente.</summary>
    [HttpPatch("Servicio/{id:int}")]
    public async Task<IActionResult> Servicio(int id, EstadoServicioSolicitud solicitud, CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct);
        if (actor is null || !(actor.EsAdministrador || actor.GestionaPedidos)) return Forbid();
        try
        {
            await using var tx = await _contexto.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var reserva = await _contexto.ReservacionesMesas.Include(r => r.Mesa).SingleOrDefaultAsync(r => r.Id == id, ct);
            if (reserva is null) return NotFound();
            if (reserva.Estado != solicitud.EstadoEsperado)
                return Conflict(new { mensaje = "La reserva cambió. Actualizá la agenda." });
            if (solicitud.Estado == 2)
            {
                if (reserva.Estado != 1 || !reserva.Mesa.Activo || reserva.FechaInicioUtc > DateTime.UtcNow || reserva.FechaFinUtc <= DateTime.UtcNow)
                    return Conflict(new { mensaje = "La llegada requiere una reserva vigente en su horario." });
                if (await _contexto.ReservacionesMesas.AnyAsync(r => r.MesaId == reserva.MesaId && r.Id != id && r.Estado == 2, ct))
                    return Conflict(new { mensaje = "La mesa todavía tiene una visita abierta." });
            }
            else if (solicitud.Estado == 4)
            {
                if (reserva.Estado != 2) return Conflict(new { mensaje = "Solo se finalizan visitas con llegada registrada." });
                var pedidos = _contexto.PedidosRestaurantes.Where(p => p.ReservacionMesaId == id);
                if (await pedidos.AnyAsync(p => p.EstadoPedido != 6 && p.EstadoPedido != 7, ct))
                    return Conflict(new { mensaje = "Hay pedidos sin entregar. Revisá la comanda." });
                var ids = await pedidos.Where(p => p.EstadoPedido != 7).Select(p => p.CuentaId).Distinct().ToArrayAsync(ct);
                var cargos = await _contexto.CargosCuenta.Where(c => ids.Contains(c.CuentaId)).GroupBy(c => c.CuentaId)
                    .Select(g => new { Id = g.Key, Total = g.Sum(c => c.Total) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
                var pagos = await _contexto.Pagos.Where(p => ids.Contains(p.CuentaId) && p.Estado == 1).GroupBy(p => p.CuentaId)
                    .Select(g => new { Id = g.Key, Total = g.Sum(p => p.Monto) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
                var reversos = await _contexto.ReversosPagos.Where(r => ids.Contains(r.Pago.CuentaId) && r.Pago.Estado == 1).GroupBy(r => r.Pago.CuentaId)
                    .Select(g => new { Id = g.Key, Total = g.Sum(r => r.Monto) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
                if (ids.Any(c => cargos.GetValueOrDefault(c) - pagos.GetValueOrDefault(c) + reversos.GetValueOrDefault(c) > 0))
                    return Conflict(new { mensaje = "La visita tiene saldo pendiente. Registrá el pago en caja." });
            }
            else return BadRequest(new { mensaje = "Elegí registrar llegada o finalizar visita." });
            reserva.Estado = solicitud.Estado;
            AuditoriaServicio.RegistrarExito(_contexto, User, solicitud.Estado == 2 ? "LLEGADA" : "FINALIZAR", "ReservacionMesa", id);
            await _contexto.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return NoContent();
        }
        catch (Exception error) when (error is SqlException { Number: 1205 } || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        { return Conflict(new { mensaje = "Hubo otra operación simultánea. Actualizá la agenda." }); }
    }

    /// <summary>El estado observado impide aplicar una confirmación de una ficha desactualizada.</summary>
    public sealed record EstadoServicioSolicitud([Range(1,4)] byte Estado, [Range(1,4)] byte EstadoEsperado);

    /// <summary>Normaliza la precisión del horario antes de comparar los intervalos en SQL.</summary>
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
