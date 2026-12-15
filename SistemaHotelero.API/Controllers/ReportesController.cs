using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
/// <summary>Consulta cobros y producción del restaurante por fecha local, con acceso reservado al administrador.</summary>
public class ReportesController : ControllerBase
{
    private const byte EstadoFacturaEmitida = 1;
    private const byte EstadoPedidoEntregado = 6;
    private readonly HotelContext _contexto;

    public ReportesController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Financiero")]
    public async Task<IActionResult> Financiero(
        [FromQuery] DateOnly desde,
        [FromQuery] DateOnly hasta,
        CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var periodo = ObtenerPeriodoUtc(desde, hasta);
        if (periodo is null)
            return BadRequest(new { mensaje = "Indicá un rango válido en formato AAAA-MM-DD." });

        var (inicioUtc, finUtc) = periodo.Value;

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            // Costa Rica usa UTC-6 todo el año. La fecha agrupada es la del hotel, no la del servidor.
            var pagos = await _contexto.Pagos
                .Where(p => p.Estado == (byte)EstadoPago.Aplicado && p.FechaPagoUtc >= inicioUtc && p.FechaPagoUtc < finUtc)
                .GroupBy(p => new { Fecha = p.FechaPagoUtc.AddHours(-6).Date, p.MetodoPago })
                .Select(g => new { g.Key.Fecha, g.Key.MetodoPago, Cantidad = g.Count(), Monto = g.Sum(p => p.Monto) })
                .ToListAsync(cancellationToken);
            var reversos = await _contexto.ReversosPagos
                .Where(r => r.Pago.Estado == (byte)EstadoPago.Aplicado && r.FechaUtc >= inicioUtc && r.FechaUtc < finUtc)
                .GroupBy(r => new { Fecha = r.FechaUtc.AddHours(-6).Date, r.Pago.MetodoPago })
                .Select(g => new { g.Key.Fecha, g.Key.MetodoPago, Monto = g.Sum(r => r.Monto) })
                .ToListAsync(cancellationToken);
            var totalCobrado = pagos.Sum(p => p.Monto);
            var totalDevuelto = reversos.Sum(r => r.Monto);
            var porMetodo = pagos.Select(p => p.MetodoPago).Union(reversos.Select(r => r.MetodoPago)).OrderBy(m => m)
                .Select(m => new
                {
                    metodoPago = m,
                    cantidad = pagos.Where(p => p.MetodoPago == m).Sum(p => p.Cantidad),
                    cobrado = pagos.Where(p => p.MetodoPago == m).Sum(p => p.Monto),
                    devuelto = reversos.Where(r => r.MetodoPago == m).Sum(r => r.Monto)
                }).ToList();
            var porDia = Enumerable.Range(0, hasta.DayNumber - desde.DayNumber + 1).Select(i => desde.AddDays(i))
                .Select(d => new
                {
                    fecha = d,
                    cobrado = pagos.Where(p => DateOnly.FromDateTime(p.Fecha) == d).Sum(p => p.Monto),
                    devuelto = reversos.Where(r => DateOnly.FromDateTime(r.Fecha) == d).Sum(r => r.Monto)
                }).ToList();

            var totalFacturado = await _contexto.Facturas
                .Where(factura => factura.Estado == EstadoFacturaEmitida
                    && factura.FechaEmisionUtc >= inicioUtc && factura.FechaEmisionUtc < finUtc)
                .SumAsync(factura => (decimal?)factura.Total, cancellationToken) ?? 0m;

            await transaccion.CommitAsync(cancellationToken);

            return Ok(new
            {
                desde,
                hasta,
                totalCobrado,
                totalDevuelto,
                cobroNeto = totalCobrado - totalDevuelto,
                totalFacturado,
                porMetodo,
                porDia
            });
        }
        catch (SqlException error) when (error.Number == 1205)
        {
            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a consultar." });
        }
    }

    [HttpGet("Restaurante")]
    public async Task<IActionResult> Restaurante(
        [FromQuery] DateOnly desde,
        [FromQuery] DateOnly hasta,
        CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var periodo = ObtenerPeriodoUtc(desde, hasta);
        if (periodo is null)
            return BadRequest(new { mensaje = "Indicá un rango válido en formato AAAA-MM-DD." });

        var (inicioUtc, finUtc) = periodo.Value;

        var porEstado = await _contexto.PedidosRestaurantes
            .Where(pedido => pedido.FechaPedidoUtc >= inicioUtc
                && pedido.FechaPedidoUtc < finUtc)
            .GroupBy(pedido => pedido.EstadoPedido)
            .Select(grupo => new
            {
                estado = grupo.Key,
                cantidad = grupo.Count(),
                importe = grupo.Sum(pedido => pedido.Total)
            })
            .OrderBy(grupo => grupo.estado)
            .ToListAsync(cancellationToken);

        var entregados = porEstado.SingleOrDefault(grupo => grupo.estado == EstadoPedidoEntregado);

        return Ok(new
        {
            desde,
            hasta,
            cantidadPedidos = porEstado.Sum(grupo => grupo.cantidad),
            cantidadEntregados = entregados?.cantidad ?? 0,
            importeEntregado = entregados?.importe ?? 0m,
            porEstado
        });
    }

    private async Task<IActionResult?> VerificarAdministradorAsync(
        CancellationToken cancellationToken)
    {
        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))
            return Unauthorized();

        var ahora = DateTime.UtcNow;
        var esAdministrador = await _contexto.Usuarios.AnyAsync(
            usuario => usuario.Id == usuarioId
                && usuario.Activo
                && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= ahora)
                && usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
            cancellationToken);

        return esAdministrador ? null : Forbid();
    }

    private static (DateTime InicioUtc, DateTime FinUtc)? ObtenerPeriodoUtc(
        DateOnly desde, DateOnly hasta)
    {
        if (desde == default || hasta < desde || hasta == DateOnly.MaxValue || hasta.DayNumber - desde.DayNumber >= 366)
            return null;

        var zonaHotel = ObtenerZonaHotel();
        var inicioUtc = TimeZoneInfo.ConvertTimeToUtc(
            desde.ToDateTime(TimeOnly.MinValue), zonaHotel);
        var finUtc = TimeZoneInfo.ConvertTimeToUtc(
            hasta.AddDays(1).ToDateTime(TimeOnly.MinValue), zonaHotel);

        return (inicioUtc, finUtc);
    }

    private static TimeZoneInfo ObtenerZonaHotel()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Costa_Rica");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Central America Standard Time");
        }
    }
}
