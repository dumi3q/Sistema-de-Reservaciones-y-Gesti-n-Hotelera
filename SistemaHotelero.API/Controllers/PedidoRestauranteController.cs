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

[ApiController]

[Authorize]

[Route("api/[controller]")]

public class PedidoRestauranteController : ControllerBase

{

    private const byte ModalidadHabitacion = 1;
    private const byte EstadoEntregado = 6;
    private const byte EstadoCancelado = 7;
    private readonly HotelContext _contexto;

    public PedidoRestauranteController(HotelContext contexto)

    {

        _contexto = contexto;

    }
    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(
        CancellationToken cancellationToken,
        [FromQuery, Range(1, 7)] byte? estado = null,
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
                && (actor.EsAdministrador || actor.GestionaPedidos || item.Cliente.PersonaId == actor.PersonaId))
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

    [HttpGet("Consultar/{id:int}")]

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

                pedido.EstadoPedido,

                pedido.FechaPedidoUtc,

                pedido.Total,

                Detalles = pedido.DetallePedidos

                    .OrderBy(detalle => detalle.Id)

                    .Select(detalle => new

                    {

                        detalle.PlatilloId,

                        Platillo = detalle.Platillo.Nombre,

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

    [HttpPatch("CambiarEstado/{id:int}")]

    public async Task<IActionResult> CambiarEstado(

    int id,

    [FromQuery] byte estado,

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

            var cuentaValida = await _contexto.Cuentas.AnyAsync(cuenta =>
                cuenta.Id == solicitud.CuentaId
                    && cuenta.ClienteId == solicitud.ClienteId
                    && cuenta.Estado == (byte)EstadoCuenta.Abierta
                    && cuenta.FechaCierreUtc == null
                    && (actor.EsAdministrador || cuenta.Cliente.PersonaId == actor.PersonaId),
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

                    reservacion.Estado != 3 &&

                    reservacion.ClienteId == solicitud.ClienteId,

                    cancellationToken))

            {

                return BadRequest(new { mensaje = "La reservación de mesa no pertenece al cliente." });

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

    [HttpPut("Editar/{id:int}")]
    public async Task<IActionResult> Editar(
        int id,
        [FromBody] EditarPedidoRestauranteSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();

        var pedido = await _contexto.PedidosRestaurantes
            .Include(item => item.DetallePedidos)
            .Include(item => item.Cuenta)
            .SingleOrDefaultAsync(item => item.Id == id
                && (actor.EsAdministrador || item.Cliente.PersonaId == actor.PersonaId),
                cancellationToken);

        if (pedido is null)
            return NotFound(new { mensaje = "No se encontró el pedido." });

        if (pedido.EstadoPedido is not (1 or 2) || pedido.Cuenta.FechaCierreUtc is not null)
            return Conflict(new { mensaje = "Solo se puede editar un pedido antes de preparación, con la cuenta abierta." });

        var (detalles, error) = await PrepararDetallesAsync(solicitud.Detalles, cancellationToken);
        if (error is not null)
            return error;

        _contexto.DetallePedidos.RemoveRange(pedido.DetallePedidos);
        pedido.DetallePedidos = detalles;
        pedido.Instrucciones = solicitud.Instrucciones;
        AplicarTotales(pedido);

        try
        {
            AuditoriaServicio.RegistrarExito(_contexto, User, "EDITAR", "PedidoRestaurante", pedido.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { mensaje = "El pedido cambió. Volvé a consultar su estado." });
        }
    }

    private async Task<(List<DetallePedido> Detalles, IActionResult? Error)> PrepararDetallesAsync(
        List<CrearDetallePedidoSolicitud> solicitud,
        CancellationToken cancellationToken)
    {
        if (solicitud.Any(detalle => detalle is null))
            return ([], BadRequest(new { mensaje = "Cada detalle debe indicar un platillo y una cantidad." }));

        var platilloIds = solicitud.Select(detalle => detalle.PlatilloId).Distinct().ToArray();
        var precios = await _contexto.Platillos
            .Where(platillo => platilloIds.Contains(platillo.Id) && platillo.Activo
                && platillo.Categoria.Activo && platillo.Disponible && platillo.Precio > 0)
            .ToDictionaryAsync(platillo => platillo.Id, platillo => platillo.Precio, cancellationToken);

        if (precios.Count != platilloIds.Length)
            return ([], BadRequest(new { mensaje = "Hay platillos que ya no están disponibles." }));

        var impuesto = await ImpuestoVigenteAsync(AccesoOperaciones.HoyHotel(), cancellationToken);
        var detalles = new List<DetallePedido>();

        foreach (var item in solicitud)
        {
            var precio = precios[item.PlatilloId];
            var subtotal = precio * item.Cantidad;
            var montoImpuesto = Math.Round(subtotal * (impuesto?.Porcentaje ?? 0m) / 100m,
                2, MidpointRounding.AwayFromZero);

            detalles.Add(new DetallePedido
            {
                PlatilloId = item.PlatilloId,
                Cantidad = item.Cantidad,
                PrecioUnitario = precio,
                Subtotal = subtotal,
                Impuestos = montoImpuesto,
                Total = subtotal + montoImpuesto,
                Instrucciones = item.Instrucciones
            });
        }

        if (detalles.Sum(item => item.Total) > 9999999999999999.99m)
            return ([], BadRequest(new { mensaje = "El total supera el monto permitido." }));

        return (detalles, null);
    }

    private Task<Impuesto?> ImpuestoVigenteAsync(DateOnly fecha, CancellationToken cancellationToken)
    {
        return _contexto.Impuestos.AsNoTracking()
            .Where(impuesto => impuesto.Activo && impuesto.Ambito == (byte)AmbitoImpuesto.Restaurante
                && impuesto.VigenteDesde <= fecha
                && (impuesto.VigenteHasta == null || impuesto.VigenteHasta >= fecha))
            .OrderByDescending(impuesto => impuesto.VigenteDesde)
            .ThenByDescending(impuesto => impuesto.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static void AplicarTotales(PedidosRestaurante pedido)
    {
        pedido.Subtotal = pedido.DetallePedidos.Sum(detalle => detalle.Subtotal);
        pedido.Impuestos = pedido.DetallePedidos.Sum(detalle => detalle.Impuestos);
        pedido.Descuento = pedido.DetallePedidos.Sum(detalle => detalle.Descuento);
        pedido.Total = pedido.DetallePedidos.Sum(detalle => detalle.Total) + pedido.Recargos;
    }

    private static bool EsInterbloqueo(Exception error) =>
        error is SqlException { Number: 1205 } ||
        error is DbUpdateException { InnerException: SqlException { Number: 1205 } };
}

public sealed class EditarPedidoRestauranteSolicitud
{
    [StringLength(500)]
    public string? Instrucciones { get; set; }

    [Required, MinLength(1)]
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

    [Required, MinLength(1)]

    public List<CrearDetallePedidoSolicitud> Detalles { get; set; } = new();

}

public class CrearDetallePedidoSolicitud

{

    [Range(1, int.MaxValue)]

    public int PlatilloId { get; set; }

    [Range(1, short.MaxValue)]

    public short Cantidad { get; set; }

    [StringLength(300)]

    public string? Instrucciones { get; set; }

}