using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class CajaController(HotelContext contexto) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Consultar(CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(contexto, usuarioId.Value, cancellationToken);
        if (actor?.EsAdministrador != true)
            return Forbid();

        var cuentas = await contexto.Cuentas.AsNoTracking()
            .Where(cuenta => cuenta.Estado == (byte)EstadoCuenta.Abierta && cuenta.FechaCierreUtc == null)
            .OrderBy(cuenta => cuenta.Id)
            .Select(cuenta => new
            {
                cuenta.Id,
                cuenta.ClienteId,
                cuenta.Tipo,
                cuenta.Estado,
                cuenta.ReservacionId,
                reservaCodigo = cuenta.Reservacion == null ? null : cuenta.Reservacion.Codigo,
                reservaEstado = cuenta.Reservacion == null ? (byte?)null : cuenta.Reservacion.Estado,
                anticipoRequerido = cuenta.Reservacion == null ? 0m : cuenta.Reservacion.AnticipoRequerido,
                reservaTotal = cuenta.Reservacion == null ? (decimal?)null : cuenta.Reservacion.Total,
                fechaLimiteUtc = cuenta.Reservacion == null ? null : cuenta.Reservacion.FechaExpiracionPendienteUtc,
                huesped = cuenta.Cliente.Persona.Nombres + " " + cuenta.Cliente.Persona.Apellidos,
                totalCargos = cuenta.CargosCuenta.Sum(cargo => (decimal?)cargo.Total) ?? 0m,
                totalPagos = cuenta.Pagos.Where(pago => pago.Estado == (byte)EstadoPago.Aplicado)
                    .Sum(pago => (decimal?)pago.Monto) ?? 0m,
                totalReversos = contexto.ReversosPagos.Where(reverso => reverso.Pago.CuentaId == cuenta.Id
                    && reverso.Pago.Estado == (byte)EstadoPago.Aplicado)
                    .Sum(reverso => (decimal?)reverso.Monto) ?? 0m
            })
            .ToListAsync(cancellationToken);

        var estadias = await contexto.Set<Estadia>().AsNoTracking()
            .Where(estadia => estadia.Estado == (byte)EstadoEstadia.Activa
                && estadia.CheckOutRealUtc == null
                && estadia.ReservacionHabitacion.Reservacion.Cuenta != null
                && estadia.ReservacionHabitacion.Reservacion.Cuenta.Estado == (byte)EstadoCuenta.Abierta
                && estadia.ReservacionHabitacion.Reservacion.Cuenta.FechaCierreUtc == null)
            .OrderBy(estadia => estadia.ReservacionHabitacion.Habitacion.Numero)
            .Select(estadia => new
            {
                estadia.Id,
                habitacion = estadia.ReservacionHabitacion.Habitacion.Numero,
                estadia.ReservacionHabitacion.Reservacion.ClienteId
            })
            .ToListAsync(cancellationToken);

        var pagos = await contexto.Pagos.AsNoTracking()
            .OrderByDescending(pago => pago.FechaPagoUtc)
            .ThenByDescending(pago => pago.Id)
            .Take(100)
            .Select(pago => new
            {
                pago.Id,
                pago.CuentaId,
                pago.FechaPagoUtc,
                pago.MetodoPago,
                pago.Estado,
                pago.Monto,
                totalReversos = pago.ReversosPagos.Sum(reverso => (decimal?)reverso.Monto) ?? 0m
            })
            .ToListAsync(cancellationToken);

        var facturas = await contexto.Facturas.AsNoTracking()
            .OrderByDescending(factura => factura.FechaEmisionUtc)
            .ThenByDescending(factura => factura.Id)
            .Take(100)
            .Select(factura => new { factura.Id, factura.Numero, factura.CuentaId, factura.Total })
            .ToListAsync(cancellationToken);

        return Ok(new { cuentas, estadias, pagos, facturas });
    }

    [HttpPost("{cuentaId:int}/Trasladar/{estadiaId:int}")]
    public async Task<IActionResult> Trasladar(int cuentaId, int estadiaId, CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        try
        {
            await using var transaccion = await contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var actor = await AccesoOperaciones.ObtenerAsync(contexto, usuarioId.Value, cancellationToken);
            if (actor?.EsAdministrador != true)
                return Forbid();

            var origen = await contexto.Cuentas.SingleOrDefaultAsync(
                cuenta => cuenta.Id == cuentaId && cuenta.Tipo == (byte)TipoCuenta.Consumo,
                cancellationToken);
            var destino = await contexto.Set<Estadia>()
                .Where(estadia => estadia.Id == estadiaId && estadia.Estado == (byte)EstadoEstadia.Activa
                    && estadia.CheckOutRealUtc == null)
                .Select(estadia => estadia.ReservacionHabitacion.Reservacion.Cuenta)
                .SingleOrDefaultAsync(cancellationToken);

            if (origen is null || destino is null || destino.Tipo != (byte)TipoCuenta.Hospedaje)
                return NotFound(new { mensaje = "No se encontró la cuenta de consumo o la estadía activa." });

            if (!EstaAbierta(origen) || !EstaAbierta(destino) || origen.ClienteId != destino.ClienteId)
                return Conflict(new { mensaje = "Las dos cuentas deben estar abiertas y pertenecer al mismo cliente." });

            var tieneMovimientos = await contexto.Cuentas.AnyAsync(cuenta =>
                (cuenta.Id == origen.Id && (cuenta.Pagos.Any() || cuenta.Facturas.Any()))
                || (cuenta.Id == destino.Id && cuenta.Facturas.Any()), cancellationToken);
            if (tieneMovimientos)
                return Conflict(new { mensaje = "El traslado requiere una cuenta de consumo sin pagos ni facturas y una cuenta de hospedaje sin facturar." });

            var cargos = await contexto.CargosCuenta
                .Include(cargo => cargo.Pedido)
                .Where(cargo => cargo.CuentaId == origen.Id)
                .ToListAsync(cancellationToken);

            const byte entregado = 6;
            if (cargos.Count == 0 || cargos.Any(cargo => cargo.Tipo != (byte)TipoCargo.Pedido
                || cargo.CargoRevertidoId != null || cargo.Pedido is null || cargo.Pedido.CuentaId != origen.Id
                || cargo.Pedido.ClienteId != origen.ClienteId || cargo.Pedido.EstadoPedido != entregado))
            {
                return Conflict(new { mensaje = "Solo se pueden trasladar cargos vigentes de pedidos entregados." });
            }

            foreach (var cargo in cargos)
            {
                cargo.CuentaId = destino.Id;
                cargo.EstadiaId = estadiaId;
                cargo.Pedido!.CuentaId = destino.Id;
                cargo.Pedido.EstadiaId = estadiaId;
                AuditoriaServicio.RegistrarExito(contexto, User, "TRASLADAR_CONSUMO", "CargosCuenta", cargo.Id);
            }

            await contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return Ok(new { cuentaOrigenId = origen.Id, cuentaDestinoId = destino.Id, total = cargos.Sum(cargo => cargo.Total) });
        }
        catch (Exception error) when (error is DbUpdateConcurrencyException
            || error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a consultar las cuentas." });
        }
    }

    private static bool EstaAbierta(Cuenta cuenta) =>
        cuenta.Estado == (byte)EstadoCuenta.Abierta && cuenta.FechaCierreUtc is null;
}
