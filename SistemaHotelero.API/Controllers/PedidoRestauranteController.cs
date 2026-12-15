using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazLN;
using System;
using System.Data;
using Microsoft.Data.SqlClient;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers;

/// <summary>Expone pedidos autorizados, coordina persistencia con HotelContext y registra los cargos al entregar.</summary>
[ApiController]
[Authorize]
[Route("api/[controller]")]
public class PedidoRestauranteController : ControllerBase
{
    private const byte ModalidadHabitacion = 1;
    private const byte EstadoEntregado = 6;
    private const byte EstadoCancelado = 7;
    private readonly HotelContext _contexto;
    private readonly IPedidoClienteLN _clienteLN;
    public PedidoRestauranteController(HotelContext contexto, IPedidoClienteLN clienteLN)
    {
        _contexto = contexto;
        _clienteLN = clienteLN;
    }

    /// <summary>Devuelve únicamente las habitaciones activas del titular autenticado.</summary>
    [HttpGet("MisEstadias")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> MisEstadias(CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId) return Unauthorized();
        if (await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct) is null) return Forbid();
        return Ok(await _clienteLN.EstadiasPropiasAsync(usuarioId, ct));
    }

    /// <summary>Cotiza sin guardar; crear y editar vuelven a validar los precios dentro de su operación.</summary>
    [HttpPost("Cotizar")]
    public async Task<IActionResult> Cotizar(EditarPedidoRestauranteSolicitud solicitud, CancellationToken ct, [FromQuery] int? pedidoId = null)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct);
        if (actor is null) return Forbid();
        var recargos = 0m;
        if (pedidoId is int id)
        {
            var original = await _contexto.PedidosRestaurantes.AsNoTracking().Include(p => p.Cuenta)
                .SingleOrDefaultAsync(p => p.Id == id && (actor.EsAdministrador || p.Cliente.PersonaId == actor.PersonaId), ct);
            if (original is null) return NotFound();
            if (original.EstadoPedido is not (1 or 2) || original.Cuenta.FechaCierreUtc is not null)
                return Conflict(new { mensaje = "El pedido ya no admite cambios." });
            recargos = original.Recargos;
        }
        var (detalles, error) = await PrepararDetallesAsync(solicitud.Detalles, ct);
        if (error is not null) return error;
        return Ok(new { Subtotal = detalles.Sum(d => d.Subtotal), Impuestos = detalles.Sum(d => d.Impuestos),
            Recargos = recargos, Total = detalles.Sum(d => d.Total) + recargos, Detalles = detalles.Select(d => new {
                d.PlatilloId, d.Cantidad, d.PrecioUnitario, d.Subtotal, d.Impuestos, d.Total }) });
    }

    /// <summary>Consulta pedidos autorizados con filtros y paginación en SQL.</summary>
    [HttpGet("Listar")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Listar(
        CancellationToken cancellationToken,
        [FromQuery, Range(1, 7)] byte? estado = null,
        [FromQuery, Range(1, 3)] byte? modalidad = null,
        [FromQuery] bool propios = false,
        [FromQuery, Range(1,int.MaxValue)] int? reservacionMesaId = null,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamanoPagina = 20)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();
        var pedidos = await _contexto.PedidosRestaurantes.AsNoTracking()
            .Where(item => (estado == null || item.EstadoPedido == estado)
                && (modalidad == null || item.Modalidad == modalidad)
                && (reservacionMesaId == null || item.ReservacionMesaId == reservacionMesaId)
                && ((!propios && (actor.EsAdministrador || actor.GestionaPedidos)) || item.Cliente.PersonaId == actor.PersonaId))
            .OrderByDescending(item => item.FechaPedidoUtc)
            .ThenByDescending(item => item.Id)
            .Skip((pagina - 1) * tamanoPagina)
            .Take(tamanoPagina)
            .Select(item => new
            {
                item.Id, item.CuentaId, item.Modalidad, item.EstadoPedido,
                item.FechaPedidoUtc, item.UbicacionEntrega, item.Total
            })
            .ToListAsync(cancellationToken);
        return Ok(pedidos);
    }

    /// <summary>Devuelve líneas e historial únicamente al dueño o al personal autorizado.</summary>
    [HttpGet("Consultar/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Consultar(
    int id,
    CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();
        var pedido = await _contexto.PedidosRestaurantes
            .AsNoTracking()
            .Where(pedido => pedido.Id == id
                && (actor.EsAdministrador || actor.GestionaPedidos
                    || pedido.Cliente.PersonaId == actor.PersonaId))
            .Select(pedido => new
            {
                pedido.Id,
                pedido.CuentaId,
                pedido.Modalidad,
                pedido.UbicacionEntrega,
                pedido.Instrucciones,
                Historial = pedido.HistorialPedidos.OrderBy(item => item.FechaUtc)
                    .Select(item => new { item.EstadoAnterior, item.EstadoNuevo, item.FechaUtc, item.Motivo }).ToList(),
                pedido.EstadoPedido,
                pedido.FechaPedidoUtc,
                pedido.Total,
                pedido.Impuestos,
                Detalles = pedido.DetallePedidos
                    .OrderBy(detalle => detalle.Id)
                    .Select(detalle => new
                    {
                        detalle.PlatilloId,
                        Platillo = detalle.Platillo.Nombre,
                        detalle.Instrucciones,
                        detalle.Cantidad,
                        detalle.PrecioUnitario,
                        detalle.Total
                    })
                    .ToList()
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (pedido is null)
            return NotFound(new { mensaje = "El pedido no existe." });
        return Ok(pedido);
    }

    /// <summary>Cancela antes de preparación y conserva el motivo en el historial.</summary>
    [HttpPatch("Cancelar/{id:int}")]
    [EndpointSummary("Cancela un pedido pendiente o aceptado y guarda el motivo en su historial.")]
    public async Task<IActionResult> Cancelar(int id, CancelarPedidoSolicitud solicitud, CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct);
        if (actor is null)
            return Forbid();
        var pedido = await _contexto.PedidosRestaurantes
            .Include(item => item.Cuenta)
            .SingleOrDefaultAsync(item => item.Id == id && (actor.EsAdministrador
                || actor.GestionaPedidos || item.Cliente.PersonaId == actor.PersonaId), ct);
        if (pedido is null)
            return NotFound();
        if (pedido.EstadoPedido == EstadoCancelado)
            return NoContent();
        var motivo = solicitud.Motivo.Trim();
        if (motivo.Length == 0)
            return BadRequest(new { mensaje = "Indicá el motivo de cancelación." });
        if (pedido.EstadoPedido is not (1 or 2) || pedido.Cuenta.FechaCierreUtc is not null)
            return Conflict(new { mensaje = "El pedido solo se puede cancelar antes de su preparación." });
        _contexto.HistorialPedidos.Add(new HistorialPedido
        {
            PedidoId = id, UsuarioId = usuarioId, EstadoAnterior = pedido.EstadoPedido,
            EstadoNuevo = EstadoCancelado, FechaUtc = DateTime.UtcNow, Motivo = motivo
        });
        pedido.EstadoPedido = EstadoCancelado;
        AuditoriaServicio.RegistrarExito(_contexto, User, "CANCELAR", "PedidoRestaurante", id);
        try
        {
            await _contexto.SaveChangesAsync(ct);
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { mensaje = "El pedido cambió. Volvé a consultar su estado." });
        }
    }
    public sealed record CancelarPedidoSolicitud([Required, StringLength(250)] string Motivo);

    /// <summary>Valida la secuencia y registra entrega y cargo dentro de la misma transacción.</summary>
    [HttpPatch("CambiarEstado/{id:int}")]
    public async Task<IActionResult> CambiarEstado(
    int id,
    [FromQuery, Range(1, 7)] byte estado,
    [FromQuery, Range(1, 7)] byte? estadoEsperado,
    CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
            if (actor is null || !(actor.EsAdministrador || actor.GestionaPedidos))
                return Forbid();
            var pedido = await _contexto.PedidosRestaurantes
                .Include(pedido => pedido.Cuenta)
                .SingleOrDefaultAsync(pedido => pedido.Id == id, cancellationToken);
            if (pedido is null)
                return NotFound(new { mensaje = "El pedido no existe." });
            // El trabajador confirma el estado que vio; otro cambio exige volver a consultar.
            if (estadoEsperado is not null && pedido.EstadoPedido != estadoEsperado)
                return Conflict(new { mensaje = "Otro trabajador actualizó el pedido. Volvé a consultarlo antes de continuar." });
            var estadoAnterior = pedido.EstadoPedido;
            if (estadoAnterior == estado)
                return Ok(new { pedido.Id, pedido.EstadoPedido, pedido.Total });
            var transicionValida = (estadoAnterior, estado) switch
            {
                (1, 2) or (2, 3) or (3, 4) => true,
                (4, 5) or (4, 6) or (5, 6) => true,
                _ => false
            };
            if (!transicionValida)
                return BadRequest(new { mensaje = "El pedido no puede pasar a ese estado." });
            var fechaUtc = DateTime.UtcNow;
            if (estado == EstadoEntregado)
            {
                if (pedido.Cuenta.FechaCierreUtc is not null)
                    return Conflict(new { mensaje = "La cuenta del pedido está cerrada." });
                if (pedido.Modalidad == ModalidadHabitacion)
                {
                    var estadiaActiva = await _contexto.Set<Estadia>().AnyAsync(
                        estadia => estadia.Id == pedido.EstadiaId
                            && estadia.Estado == (byte)EstadoEstadia.Activa
                            && estadia.CheckOutRealUtc == null
                            && estadia.ReservacionHabitacion.Reservacion.Cuenta != null
                            && estadia.ReservacionHabitacion.Reservacion.Cuenta.Id == pedido.CuentaId,
                        cancellationToken);
                    if (!estadiaActiva)
                        return Conflict(new { mensaje = "La estadía debe estar activa para cargar el pedido." });
                }
                var yaTieneCargo = await _contexto.CargosCuenta.AnyAsync(
                    cargo => cargo.PedidoId == id && cargo.Tipo == (byte)TipoCargo.Pedido,
                    cancellationToken);
                if (!yaTieneCargo)
                {
                    _contexto.CargosCuenta.Add(new CargosCuentum
                    {
                        CuentaId = pedido.CuentaId,
                        PedidoId = pedido.Id,
                        EstadiaId = pedido.EstadiaId,
                        Tipo = (byte)TipoCargo.Pedido,
                        Concepto = $"Pedido de restaurante #{pedido.Id}",
                        Cantidad = 1m,
                        PrecioUnitario = pedido.Subtotal + pedido.Recargos,
                        Descuento = pedido.Descuento,
                        Impuestos = pedido.Impuestos,
                        Total = pedido.Total,
                        UsuarioId = usuarioId.Value,
                        FechaUtc = fechaUtc
                    });
                }
            }
            pedido.EstadoPedido = estado;
            _contexto.HistorialPedidos.Add(new HistorialPedido
            {
                PedidoId = pedido.Id,
                UsuarioId = usuarioId.Value,
                EstadoAnterior = estadoAnterior,
                EstadoNuevo = estado,
                FechaUtc = fechaUtc
            });
            AuditoriaServicio.RegistrarExito(_contexto, User, "CAMBIAR_ESTADO", "PedidoRestaurante", pedido.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return Ok(new { pedido.Id, pedido.EstadoPedido, pedido.Total });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { mensaje = "El pedido cambió. Volvé a consultar su estado." });
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a consultar el pedido." });
        }
    }

    /// <summary>El mesero envía una comanda de una visita activa; cuenta y cliente se resuelven en el servidor.</summary>
    [HttpPost("CrearMesa/{reservacionId:int}")]
    public async Task<IActionResult> CrearMesa(int reservacionId, EditarPedidoRestauranteSolicitud solicitud, CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct);
        if (actor is null || !(actor.EsAdministrador || actor.GestionaPedidos)) return Forbid();
        var reserva = await _contexto.ReservacionesMesas.AsNoTracking().Include(r => r.Mesa)
            .SingleOrDefaultAsync(r => r.Id == reservacionId && r.Estado == 2, ct);
        if (reserva is null) return Conflict(new { mensaje = "Registrá la llegada de una reserva vigente antes de tomar la comanda." });
        return await Crear(new CrearPedidoRestauranteSolicitud { ClienteId = reserva.ClienteId, CuentaId = 0,
            Modalidad = 2, ReservacionMesaId = reservacionId, UbicacionEntrega = "Mesa " + reserva.Mesa.Numero,
            Detalles = solicitud.Detalles, Instrucciones = solicitud.Instrucciones, TotalEsperado = solicitud.TotalEsperado }, ct);
    }

    /// <summary>Valida cuenta, destino y precios vigentes antes de guardar la comanda.</summary>
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        [FromBody] CrearPedidoRestauranteSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        if (solicitud.Detalles.Any(detalle => detalle is null))
            return BadRequest(new { mensaje = "Cada detalle debe indicar un platillo y una cantidad." });
        if (solicitud.Modalidad == 1 && solicitud.EstadiaId is null)
            return BadRequest(new { mensaje = "La modalidad 1 requiere una estadía." });
        if (solicitud.Modalidad == 2 && solicitud.ReservacionMesaId is null)
            return BadRequest(new { mensaje = "La modalidad 2 requiere una reservación de mesa." });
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
            if (solicitud.Modalidad == 2 && solicitud.CuentaId == 0 && (actor.EsAdministrador || actor.GestionaPedidos))
            {
                var valida = await _contexto.ReservacionesMesas.AnyAsync(r => r.Id == solicitud.ReservacionMesaId
                    && r.Estado == 2 && r.ClienteId == solicitud.ClienteId && r.Mesa.Activo && r.Cliente.Activo, cancellationToken);
                if (!valida) return Conflict(new { mensaje = "La visita ya no admite comandas." });
                var cuenta = await _contexto.Cuentas.FirstOrDefaultAsync(c => c.ClienteId == solicitud.ClienteId
                    && c.Tipo == (byte)TipoCuenta.Consumo && c.Estado == 1 && c.FechaCierreUtc == null, cancellationToken);
                if (cuenta is null)
                {
                    cuenta = new Cuenta { ClienteId = solicitud.ClienteId, Tipo = (byte)TipoCuenta.Consumo, Estado = 1, FechaAperturaUtc = DateTime.UtcNow };
                    _contexto.Cuentas.Add(cuenta);
                    await _contexto.SaveChangesAsync(cancellationToken);
                }
                solicitud.CuentaId = cuenta.Id;
            }
            var cuentaValida = await _contexto.Cuentas.AnyAsync(cuenta =>
                cuenta.Id == solicitud.CuentaId
                    && cuenta.ClienteId == solicitud.ClienteId
                    && cuenta.Estado == (byte)EstadoCuenta.Abierta
                    && cuenta.FechaCierreUtc == null
                    && (actor.EsAdministrador || cuenta.Cliente.PersonaId == actor.PersonaId
                        || (actor.GestionaPedidos && solicitud.Modalidad == 2 && cuenta.Tipo == (byte)TipoCuenta.Consumo)),
                cancellationToken);
            if (!cuentaValida)
                return NotFound(new { mensaje = "No se encontró una cuenta abierta para este cliente." });
            if (solicitud.EstadiaId is int estadiaId &&
                !await _contexto.Set<Estadia>().AnyAsync(estadia =>
                    estadia.Id == estadiaId
                    && estadia.Estado == (byte)EstadoEstadia.Activa
                    && estadia.CheckOutRealUtc == null
                    && estadia.ReservacionHabitacion.Reservacion.ClienteId == solicitud.ClienteId
                    && (solicitud.Modalidad != 1
                        || (estadia.ReservacionHabitacion.Reservacion.Cuenta != null
                            && estadia.ReservacionHabitacion.Reservacion.Cuenta.Id == solicitud.CuentaId)),
                    cancellationToken))
            {
                return BadRequest(new
                {
                    mensaje = "La estadía debe estar activa y corresponder al cliente y a la cuenta de hospedaje."
                });
            }
            if (solicitud.ReservacionMesaId is int reservacionMesaId &&
                !await _contexto.Set<ReservacionesMesa>().AnyAsync(reservacion =>
                    reservacion.Id == reservacionMesaId &&
                    reservacion.Estado == 2 &&
                    reservacion.ClienteId == solicitud.ClienteId,
                    cancellationToken))
            {
                return BadRequest(new { mensaje = "La visita de mesa debe tener llegada registrada y pertenecer al cliente." });
            }
            var (detalles, error) = await PrepararDetallesAsync(solicitud.Detalles, cancellationToken);
            if (error is not null)
                return error;
            var pedido = new PedidosRestaurante
            {
                ClienteId = solicitud.ClienteId,
                CuentaId = solicitud.CuentaId,
                Modalidad = solicitud.Modalidad,
                EstadiaId = solicitud.EstadiaId,
                ReservacionMesaId = solicitud.ReservacionMesaId,
                UbicacionEntrega = solicitud.UbicacionEntrega,
                Instrucciones = solicitud.Instrucciones,
                FechaPedidoUtc = DateTime.UtcNow,
                EstadoPedido = 1
            };
            pedido.DetallePedidos = detalles;
            AplicarTotales(pedido);
            if (solicitud.TotalEsperado is decimal esperado && pedido.Total != esperado)
                return Conflict(new { mensaje = "El precio cambió. Volvé a cotizar antes de confirmar." });
            _contexto.PedidosRestaurantes.Add(pedido);
            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "PedidoRestaurante", pedido.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return StatusCode(201, new
            {
                pedido.Id,
                pedido.ClienteId,
                pedido.CuentaId,
                pedido.EstadoPedido,
                pedido.Subtotal,
                pedido.Total,
                Detalles = pedido.DetallePedidos.Select(detalle => new
                {
                    detalle.PlatilloId,
                    detalle.Cantidad,
                    detalle.PrecioUnitario,
                    detalle.Total
                })
            });
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a intentar." });
        }
    }

    /// <summary>Recalcula las líneas autorizadas sin permitir editar pedidos en preparación.</summary>
    [HttpPut("Editar/{id:int}")]
    public async Task<IActionResult> Editar(
        int id,
        [FromBody] EditarPedidoRestauranteSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
        if (actor is null) return Forbid();

        try
        {
            // La cocina no puede avanzar entre la validación y la sustitución de líneas.
            await using var transaccion = await _contexto.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);
            var pedido = await _contexto.PedidosRestaurantes
                .Include(item => item.DetallePedidos)
                .Include(item => item.Cuenta)
                .SingleOrDefaultAsync(item => item.Id == id
                    && (actor.EsAdministrador || item.Cliente.PersonaId == actor.PersonaId), cancellationToken);
            if (pedido is null) return NotFound(new { mensaje = "No se encontró el pedido." });
            if (pedido.EstadoPedido is not (1 or 2) || pedido.Cuenta.FechaCierreUtc is not null)
                return Conflict(new { mensaje = "Solo se puede editar un pedido antes de preparación, con la cuenta abierta." });

            var (detalles, error) = await PrepararDetallesAsync(solicitud.Detalles, cancellationToken);
            if (error is not null) return error;
            if (solicitud.TotalEsperado is decimal esperado && detalles.Sum(d => d.Total) + pedido.Recargos != esperado)
                return Conflict(new { mensaje = "El precio cambió. Volvé a cotizar antes de confirmar." });
            _contexto.DetallePedidos.RemoveRange(pedido.DetallePedidos);
            pedido.DetallePedidos = detalles;
            pedido.Instrucciones = solicitud.Instrucciones;
            AplicarTotales(pedido);
            AuditoriaServicio.RegistrarExito(_contexto, User, "EDITAR", "PedidoRestaurante", pedido.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { mensaje = "El pedido cambió. Volvé a consultar su estado." });
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a consultar el pedido." });
        }
    }

    /// <summary>Obtiene precios e impuestos del servidor, sin aceptar importes enviados por el cliente.</summary>
    private async Task<(List<DetallePedido> Detalles, IActionResult? Error)> PrepararDetallesAsync(
        List<CrearDetallePedidoSolicitud> solicitud,
        CancellationToken cancellationToken)
    {
        var resultado = await _clienteLN.CotizarAsync(solicitud, AccesoOperaciones.HoyHotel(), cancellationToken);
        return resultado.Success ? (resultado.Data!, null)
            : ([], BadRequest(new { mensaje = resultado.Error }));
    }

    /// <summary>Calcula los totales del encabezado a partir de las líneas persistidas.</summary>
    private static void AplicarTotales(PedidosRestaurante pedido)
    {
        pedido.Subtotal = pedido.DetallePedidos.Sum(detalle => detalle.Subtotal);
        pedido.Impuestos = pedido.DetallePedidos.Sum(detalle => detalle.Impuestos);
        pedido.Descuento = pedido.DetallePedidos.Sum(detalle => detalle.Descuento);
        pedido.Total = pedido.DetallePedidos.Sum(detalle => detalle.Total) + pedido.Recargos;
    }

    /// <summary>Reconoce conflictos de SQL que requieren volver a consultar la operación.</summary>
    private static bool EsInterbloqueo(Exception error) =>
        error is SqlException { Number: 1205 } ||
        error is DbUpdateException { InnerException: SqlException { Number: 1205 } };
}
public sealed class EditarPedidoRestauranteSolicitud
{
    [StringLength(500)]
    public string? Instrucciones { get; set; }
    [Range(typeof(decimal), "0.01", "9999999999999999.99", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)]
    public decimal? TotalEsperado { get; set; }
    [Required, MinLength(1), MaxLength(100)]
    public List<CrearDetallePedidoSolicitud> Detalles { get; set; } = [];
}
public class CrearPedidoRestauranteSolicitud
{
    [Range(1, int.MaxValue)]
    public int ClienteId { get; set; }
    [Range(1, int.MaxValue)]
    public int CuentaId { get; set; }
    [Range(1, 3)]
    public byte Modalidad { get; set; }
    public int? EstadiaId { get; set; }
    public int? ReservacionMesaId { get; set; }
    [StringLength(100)]
    public string? UbicacionEntrega { get; set; }
    [StringLength(500)]
    public string? Instrucciones { get; set; }
    [Range(typeof(decimal), "0.01", "9999999999999999.99", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)]
    public decimal? TotalEsperado { get; set; }
    [Required, MinLength(1), MaxLength(100)]
    public List<CrearDetallePedidoSolicitud> Detalles { get; set; } = new();
}
/// <summary>Alias del contrato de dominio que conserva compatibilidad con solicitudes existentes.</summary>
public class CrearDetallePedidoSolicitud : LineaPedidoSolicitud { }
