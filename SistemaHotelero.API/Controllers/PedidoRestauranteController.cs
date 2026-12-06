using System;

using System.Collections.Generic;

using System.ComponentModel.DataAnnotations;

using System.Linq;

using System.Threading;

using System.Threading.Tasks;

using Microsoft.AspNetCore.Authorization;

using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;

using SistemaHotelero.Dominio.Entidades;

using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

public class PedidoRestauranteController : ControllerBase

{

    private readonly HotelContext _contexto;

    public PedidoRestauranteController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpGet("Consultar/{id:int}")]

    public async Task<IActionResult> Consultar(

        int id,

        CancellationToken cancellationToken)

    {

        var idDelToken = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value

            ?? User.FindFirst("sub")?.Value;

        if (!int.TryParse(idDelToken, out var usuarioId) || usuarioId <= 0)

            return Unauthorized(new { mensaje = "El token no identifica a un usuario." });

        var esAdministrador = await _contexto.Set<Usuario>().AnyAsync(

            usuario => usuario.Id == usuarioId &&

                usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),

            cancellationToken);

        if (!esAdministrador)

            return Forbid();

        var pedido = await _contexto.PedidosRestaurantes

            .AsNoTracking()

            .Where(pedido => pedido.Id == id)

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

    [HttpPatch("CambiarEstado/{id:int}")]

    public async Task<IActionResult> CambiarEstado(

        int id,

        [FromQuery] byte estado,

        CancellationToken cancellationToken)

    {

        var idDelToken = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value

            ?? User.FindFirst("sub")?.Value;

        if (!int.TryParse(idDelToken, out var usuarioId) || usuarioId <= 0)

            return Unauthorized(new { mensaje = "El token no identifica a un usuario." });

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

        const byte estadoEntregado = 6;

        const byte tipoCargoPedido = 2;

        var fechaUtc = DateTime.UtcNow;

        if (estado == estadoEntregado)

        {

            if (pedido.Cuenta.FechaCierreUtc is not null)

                return Conflict(new { mensaje = "La cuenta del pedido está cerrada." });

            var yaTieneCargo = await _contexto.CargosCuenta.AnyAsync(

                cargo => cargo.PedidoId == id && cargo.Tipo == tipoCargoPedido,

                cancellationToken);

            if (!yaTieneCargo)

            {

                _contexto.CargosCuenta.Add(new CargosCuentum

                {

                    CuentaId = pedido.CuentaId,

                    PedidoId = pedido.Id,

                    EstadiaId = pedido.EstadiaId,

                    Tipo = tipoCargoPedido,

                    Concepto = $"Pedido de restaurante #{pedido.Id}",

                    Cantidad = 1m,

                    PrecioUnitario = pedido.Subtotal + pedido.Recargos,

                    Descuento = pedido.Descuento,

                    Impuestos = pedido.Impuestos,

                    Total = pedido.Total,

                    UsuarioId = usuarioId,

                    FechaUtc = fechaUtc

                });

            }

        }

        pedido.EstadoPedido = estado;

        _contexto.HistorialPedidos.Add(new HistorialPedido

        {

            PedidoId = pedido.Id,

            UsuarioId = usuarioId,

            EstadoAnterior = estadoAnterior,

            EstadoNuevo = estado,

            FechaUtc = fechaUtc

        });

        try

        {

            await _contexto.SaveChangesAsync(cancellationToken);

        }

        catch (DbUpdateConcurrencyException)

        {

            return Conflict(new { mensaje = "El pedido cambió. Volvé a consultar su estado." });

        }

        return Ok(new { pedido.Id, pedido.EstadoPedido, pedido.Total });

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

        var cuentaValida = await _contexto.Cuentas.AnyAsync(

            cuenta => cuenta.Id == solicitud.CuentaId

                && cuenta.ClienteId == solicitud.ClienteId

                && cuenta.FechaCierreUtc == null,

            cancellationToken);

        if (!cuentaValida)

            return BadRequest(new { mensaje = "La cuenta debe pertenecer al cliente y estar sin cerrar." });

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

                reservacion.Id == reservacionMesaId

                && reservacion.ClienteId == solicitud.ClienteId,

                cancellationToken))

        {

            return BadRequest(new { mensaje = "La reservación de mesa no pertenece al cliente." });

        }

        var platilloIds = solicitud.Detalles

            .Select(detalle => detalle.PlatilloId)

            .Distinct()

            .ToArray();

        var precios = await _contexto.Platillos

            .Where(platillo => platilloIds.Contains(platillo.Id)

                && platillo.Activo && platillo.Disponible && platillo.Precio > 0)

            .ToDictionaryAsync(

                platillo => platillo.Id,

                platillo => platillo.Precio,

                cancellationToken);

        if (precios.Count != platilloIds.Length)

            return BadRequest(new { mensaje = "Algún platillo no está disponible o no tiene un precio válido." });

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

        foreach (var detalle in solicitud.Detalles)

        {

            var precioUnitario = precios[detalle.PlatilloId];

            var subtotal = precioUnitario * detalle.Cantidad;

            pedido.DetallePedidos.Add(new DetallePedido

            {

                PlatilloId = detalle.PlatilloId,

                Cantidad = detalle.Cantidad,

                PrecioUnitario = precioUnitario,

                Subtotal = subtotal,

                Descuento = 0m,

                Impuestos = 0m,

                Total = subtotal,

                Instrucciones = detalle.Instrucciones

            });

        }

        pedido.Subtotal = pedido.DetallePedidos.Sum(detalle => detalle.Subtotal);

        pedido.Total = pedido.Subtotal;

        if (pedido.Total > 9999999999999999.99m)

            return BadRequest(new { mensaje = "El total supera el monto permitido." });

        _contexto.PedidosRestaurantes.Add(pedido);

        await _contexto.SaveChangesAsync(cancellationToken);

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