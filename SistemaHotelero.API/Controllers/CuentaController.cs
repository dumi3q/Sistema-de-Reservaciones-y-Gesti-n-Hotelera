using SistemaHotelero.Dominio.InterfazLN;
﻿using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;
using System.Data;
using System.Security.Claims;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

public class CuentaController : ControllerBase

{

    private const byte EstadoCuentaAbierta = 1;

    private const byte EstadoPagoAplicado = 1;

    private readonly HotelContext _contexto;
    private readonly IConfirmacionAnticipoLN _confirmacionAnticipo;

    public CuentaController(HotelContext contexto, IConfirmacionAnticipoLN confirmacionAnticipo)

    {

        _contexto = contexto;
        _confirmacionAnticipo = confirmacionAnticipo;

    }

    [HttpPost("Consumo/{clienteId:int}")]
    public async Task<IActionResult> AbrirConsumo(int clienteId, CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuarioId(out var usuarioId))
            return Unauthorized();

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
            if (actor is null)
                return Forbid();

            var clienteValido = await _contexto.Clientes.AnyAsync(cliente =>
                cliente.Id == clienteId && cliente.Activo
                    && (actor.EsAdministrador || cliente.PersonaId == actor.PersonaId),
                cancellationToken);

            if (!clienteValido)
                return NotFound(new { mensaje = "No se encontró el cliente." });

            var cuenta = await _contexto.Cuentas
                .Where(item => item.ClienteId == clienteId && item.Tipo == (byte)TipoCuenta.Consumo
                    && item.Estado == EstadoCuentaAbierta && item.FechaCierreUtc == null)
                .OrderByDescending(item => item.Id)
                .FirstOrDefaultAsync(cancellationToken);

            if (cuenta is not null)
                return Ok(new { cuentaId = cuenta.Id, cuenta.ClienteId, cuenta.Tipo });

            cuenta = new Cuenta
            {
                ClienteId = clienteId,
                Tipo = (byte)TipoCuenta.Consumo,
                Estado = EstadoCuentaAbierta,
                FechaAperturaUtc = DateTime.UtcNow
            };

            _contexto.Cuentas.Add(cuenta);
            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "ABRIR_CONSUMO", "Cuenta", cuenta.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, new { cuentaId = cuenta.Id, cuenta.ClienteId, cuenta.Tipo });
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a consultar la cuenta." });
        }
    }

    [HttpGet("{id:int}/Cargos")]
    public async Task<IActionResult> ConsultarCargos(int id, CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuarioId(out var usuarioId))
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
        if (actor is null)
            return Forbid();

        var cuenta = await _contexto.Cuentas.AsNoTracking()
            .Where(item => item.Id == id && (actor.EsAdministrador || item.Cliente.PersonaId == actor.PersonaId))
            .Select(item => new
            {
                cuentaId = item.Id,
                item.Estado,
                Cargos = item.CargosCuenta.OrderBy(cargo => cargo.Id).Select(cargo => new
                {
                    cargo.Id,
                    cargo.Concepto,
                    cargo.Cantidad,
                    cargo.PrecioUnitario,
                    cargo.Descuento,
                    cargo.Impuestos,
                    cargo.Total,
                    cargo.FechaUtc
                }).ToList()
            })
            .SingleOrDefaultAsync(cancellationToken);

        return cuenta is null ? NotFound(new { mensaje = "No se encontró la cuenta." }) : Ok(cuenta);
    }

    [HttpGet("{id:int}/Pagos")]
    [EndpointSummary("Lista los pagos y sus reversos de una cuenta accesible al usuario.")]
    public async Task<IActionResult> ListarPagos(int id, CancellationToken cancellationToken,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamano = 20)
    {
        if (!TryObtenerUsuarioId(out var usuarioId))
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
        if (actor is null)
            return Forbid();

        var cuentas = _contexto.Cuentas.AsNoTracking().Where(cuenta => cuenta.Id == id
            && (actor.EsAdministrador || cuenta.Cliente.PersonaId == actor.PersonaId));
        if (!await cuentas.AnyAsync(cancellationToken))
            return NotFound(new { mensaje = "No se encontró la cuenta." });

        var pagos = await cuentas.SelectMany(cuenta => cuenta.Pagos)
            .OrderByDescending(pago => pago.FechaPagoUtc).ThenByDescending(pago => pago.Id)
            .Skip((pagina - 1) * tamano).Take(tamano)
            .Select(pago => new
            {
                pago.Id, pago.Monto, pago.MetodoPago, pago.Referencia, pago.UltimosCuatro,
                pago.FechaPagoUtc, pago.Estado,
                reversos = pago.ReversosPagos.OrderBy(r => r.Id).Select(r => new
                {
                    r.Id, r.Monto, r.Motivo, r.FechaUtc
                }).ToList()
            }).ToListAsync(cancellationToken);
        return Ok(new { cuentaId = id, pagina, tamano, pagos });
    }

    [HttpGet("{id:int}/Pagos/{pagoId:int}/Comprobante")]
    public async Task<IActionResult> ConsultarComprobante(
        int id, int pagoId, CancellationToken cancellationToken)
    {
        if (!TryObtenerUsuarioId(out var usuarioId))
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
        if (actor is null)
            return Forbid();

        var pago = await _contexto.Pagos.AsNoTracking()
            .Where(item => item.Id == pagoId && item.CuentaId == id
                && (actor.EsAdministrador || item.Cuenta.Cliente.PersonaId == actor.PersonaId))
            .Select(item => new
            {
                pagoId = item.Id,
                item.CuentaId,
                item.FechaPagoUtc,
                item.MetodoPago,
                item.Monto,
                item.Estado,
                Simulado = item.Referencia != null && item.Referencia.StartsWith("SIMULACION:"),
                TotalReversos = item.ReversosPagos.Sum(reverso => (decimal?)reverso.Monto) ?? 0m
            })
            .SingleOrDefaultAsync(cancellationToken);

        if (pago is null)
            return NotFound(new { mensaje = "No se encontró el pago." });

        return Ok(new
        {
            numero = $"PAGO-{pago.pagoId:D8}",
            pago.pagoId,
            pago.CuentaId,
            pago.FechaPagoUtc,
            pago.MetodoPago,
            pago.Monto,
            pago.Estado,
            pago.TotalReversos,
            pago.Simulado,
            montoNeto = pago.Estado == EstadoPagoAplicado ? pago.Monto - pago.TotalReversos : 0m
        });
    }

    [HttpGet("Saldo/{id:int}")]

    public async Task<IActionResult> Saldo(

        int id,

        CancellationToken cancellationToken)

    {

        if (!TryObtenerUsuarioId(out var usuarioId))

            return Unauthorized();

        var cuenta = await ConsultarSaldo(id, usuarioId, cancellationToken);

        if (cuenta is null)

            return NotFound(new { mensaje = "No se encontró la cuenta." });

        return Ok(new

        {

            CuentaId = cuenta.Id,

            cuenta.TotalCargos,

            cuenta.PagosNetos,

            cuenta.Saldo

        });

    }

    [HttpPost("{id:int}/Pagos")]

    public async Task<IActionResult> RegistrarPago(

        int id,

        [FromBody] RegistrarPagoSolicitud solicitud,

        CancellationToken cancellationToken)

    {

        if (!TryObtenerUsuarioId(out var usuarioId))

            return Unauthorized();

        if (!await EsAdministrador(usuarioId, cancellationToken))

            return Forbid();

        if (solicitud.Monto <= 0 || decimal.Round(solicitud.Monto, 2) != solicitud.Monto)

            return BadRequest(new { mensaje = "Ingresá un monto positivo con hasta dos decimales." });

        if (solicitud.ClaveIdempotencia == Guid.Empty)

            return BadRequest(new { mensaje = "Ingresá una clave de idempotencia válida." });

        if (solicitud.MetodoPago is < 1 or > 3)

            return BadRequest(new { mensaje = "El método de pago debe ser 1, 2 o 3." });

        var referencia = solicitud.Referencia?.Trim();

        if (string.IsNullOrEmpty(referencia))

            referencia = null;

        if (solicitud.MetodoPago != 1 && referencia is null)

            return BadRequest(new { mensaje = "Este método requiere una referencia." });

        var maximoReferencia = _contexto.Model.FindEntityType(typeof(Pago))

            ?.FindProperty(nameof(Pago.Referencia))?.GetMaxLength();

        if (maximoReferencia is int maximo && referencia?.Length > maximo)

            return BadRequest(new { mensaje = $"La referencia admite hasta {maximo} caracteres." });

        if (solicitud.UltimosCuatro is { } digitos &&

            (solicitud.MetodoPago != 2 || digitos.Length != 4 ||

                digitos.Any(digito => digito is < '0' or > '9')))

        {

            return BadRequest(new { mensaje = "Los últimos cuatro dígitos solo aplican al método 2." });

        }

        var pago = new Pago

        {

            CuentaId = id,

            UsuarioId = usuarioId,

            Monto = solicitud.Monto,

            MetodoPago = solicitud.MetodoPago,

            Referencia = referencia,

            UltimosCuatro = solicitud.UltimosCuatro,

            ClaveIdempotencia = solicitud.ClaveIdempotencia,

            Estado = EstadoPagoAplicado,

            FechaPagoUtc = DateTime.UtcNow

        };

        try

        {

            await using var transaccion = await _contexto.Database

                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var existente = await BuscarPago(pago.ClaveIdempotencia, cancellationToken);

            if (existente is not null)

                return ResponderPagoExistente(existente, pago);

            var cuenta = await ConsultarSaldo(id, usuarioId, cancellationToken);

            if (cuenta is null)

                return NotFound(new { mensaje = "No se encontró la cuenta." });

            // Una reserva cancelada, finalizada o vencida no admite pagos nuevos.
            var reserva = await _contexto.Reservaciones.AsNoTracking()
                .Where(r => r.Cuenta != null && r.Cuenta.Id == id)
                .Select(r => new { r.Estado, r.FechaExpiracionPendienteUtc })
                .SingleOrDefaultAsync(cancellationToken);
            var ahoraPago = DateTime.UtcNow;
            if (reserva is not null && (reserva.Estado == (byte)EstadoReservacion.Cancelada
                || reserva.Estado == (byte)EstadoReservacion.Finalizada
                || (reserva.Estado == (byte)EstadoReservacion.PendientePago
                    && reserva.FechaExpiracionPendienteUtc < ahoraPago)))
                return Conflict(new { mensaje = "La reserva está cancelada, finalizada o vencida. Revisá su estado antes de registrar el pago." });
            pago.FechaPagoUtc = ahoraPago;

            if (!cuenta.Abierta)

                return Conflict(new { mensaje = "La cuenta está cerrada." });
            if (pago.Monto > cuenta.Saldo)

            {

                var ahoraUtc = DateTime.UtcNow;

                var anticipoRequerido = await _contexto.Reservaciones

                    .AsNoTracking()

                    .Where(reservacion =>

                        reservacion.Cuenta != null &&

                        reservacion.Cuenta.Id == id &&

                        reservacion.Estado == (byte)EstadoReservacion.PendientePago &&

                        reservacion.FechaExpiracionPendienteUtc >= ahoraUtc)

                    .Select(reservacion => (decimal?)reservacion.AnticipoRequerido)

                    .SingleOrDefaultAsync(cancellationToken);

                if (anticipoRequerido is null ||

                    pago.Monto > anticipoRequerido.Value - cuenta.PagosNetos)

                {

                    return BadRequest(new

                    {

                        mensaje = "El monto supera el saldo o el anticipo pendiente."

                    });

                }

            }


            _contexto.Pagos.Add(pago);

            await _contexto.SaveChangesAsync(cancellationToken);
            // El pago y la confirmación del anticipo se confirman o revierten juntos.
            await _confirmacionAnticipo.IntentarAsync(id, usuarioId, pago.FechaPagoUtc, cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "REGISTRAR", "Pago", pago.Id);
            await _contexto.SaveChangesAsync(cancellationToken);

            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, DatosPago(pago));

        }

        catch (DbUpdateException error) when (

            error.InnerException is SqlException { Number: 2601 or 2627 })

        {

            var existente = await BuscarPago(pago.ClaveIdempotencia, cancellationToken);

            if (existente is null)

                throw;

            return ResponderPagoExistente(existente, pago);

        }

        catch (Exception error) when (

            error is SqlException { Number: 1205 } ||

            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })

        {

            return Conflict(new { mensaje = "Volvé a intentar con la misma clave de idempotencia." });

        }

    }

    [HttpPost("{id:int}/Pagos/{pagoId:int}/Reversos")]

    [ProducesResponseType(201)]

    public async Task<IActionResult> RegistrarReverso(

        int id,

        int pagoId,

        [FromBody] RegistrarReversoSolicitud solicitud,

        CancellationToken cancellationToken)

    {

        if (!TryObtenerUsuarioId(out var usuarioId))

            return Unauthorized();

        if (!await EsAdministrador(usuarioId, cancellationToken))

            return Forbid();

        if (solicitud.Monto <= 0 || decimal.Round(solicitud.Monto, 2) != solicitud.Monto)

            return BadRequest(new { mensaje = "Ingresá un monto positivo con hasta dos decimales." });

        var motivo = solicitud.Motivo?.Trim();

        if (string.IsNullOrEmpty(motivo) || motivo.Length > 300)

            return BadRequest(new { mensaje = "Ingresá un motivo de 1 a 300 caracteres." });

        try

        {

            await using var transaccion = await _contexto.Database

                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var pago = await (

                from pagoCuenta in _contexto.Pagos.AsNoTracking()

                join cuenta in _contexto.Cuentas.AsNoTracking()

                    on pagoCuenta.CuentaId equals cuenta.Id

                where pagoCuenta.Id == pagoId && cuenta.Id == id

                select new

                {

                    pagoCuenta.Estado,

                    pagoCuenta.Monto,

                    CuentaAbierta = cuenta.Estado == EstadoCuentaAbierta &&

                        cuenta.FechaCierreUtc == null,

                    TotalReversado = pagoCuenta.ReversosPagos

                        .Sum(reverso => (decimal?)reverso.Monto) ?? 0m

                })

                .SingleOrDefaultAsync(cancellationToken);

            if (pago is null)

                return NotFound(new { mensaje = "No se encontró ese pago en la cuenta." });

            if (!pago.CuentaAbierta)

                return Conflict(new { mensaje = "La cuenta está cerrada." });

            if (pago.Estado != EstadoPagoAplicado)

                return Conflict(new { mensaje = "Solo se pueden reversar pagos aplicados." });

            var disponible = pago.Monto - pago.TotalReversado;

            if (solicitud.Monto > disponible)

            {

                return BadRequest(new

                {

                    mensaje = "El monto supera lo que queda disponible para reversar.",

                    disponible

                });

            }

            var reverso = new ReversosPago

            {

                PagoId = pagoId,

                UsuarioId = usuarioId,

                Monto = solicitud.Monto,

                Motivo = motivo,

                FechaUtc = DateTime.UtcNow

            };

            _contexto.ReversosPagos.Add(reverso);

            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "REVERSAR", "Pago", pagoId);
            await _contexto.SaveChangesAsync(cancellationToken);

            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, new

            {

                CuentaId = id,

                reverso.PagoId,

                reverso.Monto,

                reverso.Motivo,

                DisponibleParaReversar = disponible - reverso.Monto

            });

        }

        catch (Exception error) when (

            error is SqlException { Number: 1205 } ||

            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })

        {

            return Conflict(new

            {

                mensaje = "Hubo otro movimiento simultáneo. Consultá el saldo antes de volver a intentar."

            });

        }

    }

    private bool TryObtenerUsuarioId(out int usuarioId)

    {

        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)

            ?? User.FindFirstValue("sub");

        return int.TryParse(idDelToken, out usuarioId);

    }

    private Task<bool> EsAdministrador(

        int usuarioId,

        CancellationToken cancellationToken)

    {

        return _contexto.Usuarios.AnyAsync(usuario =>

            usuario.Id == usuarioId && usuario.Activo &&

            usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),

            cancellationToken);

    }

    private Task<SaldoCuenta?> ConsultarSaldo(

        int id,

        int usuarioId,

        CancellationToken cancellationToken)

    {

        return _contexto.Cuentas

            .AsNoTracking()

            .Where(cuenta => cuenta.Id == id && _contexto.Usuarios.Any(usuario =>

                usuario.Id == usuarioId && usuario.Activo &&

                (usuario.PersonaId == cuenta.Cliente.PersonaId ||

                    usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"))))

            .Select(cuenta => new SaldoCuenta(

                cuenta.Id,

                cuenta.Estado == EstadoCuentaAbierta && cuenta.FechaCierreUtc == null,

                cuenta.CargosCuenta.Sum(cargo => (decimal?)cargo.Total) ?? 0m,

                cuenta.Pagos.Where(pago => pago.Estado == EstadoPagoAplicado)

                    .Sum(pago => (decimal?)pago.Monto) ?? 0m,

                _contexto.ReversosPagos

                    .Where(reverso => reverso.Pago.CuentaId == cuenta.Id &&

                        reverso.Pago.Estado == EstadoPagoAplicado)

                    .Sum(reverso => (decimal?)reverso.Monto) ?? 0m))

            .SingleOrDefaultAsync(cancellationToken);

    }

    private Task<Pago?> BuscarPago(Guid clave, CancellationToken cancellationToken)

    {

        return _contexto.Pagos.AsNoTracking()

            .SingleOrDefaultAsync(pago => pago.ClaveIdempotencia == clave, cancellationToken);

    }

    private IActionResult ResponderPagoExistente(Pago existente, Pago solicitado)

    {

        if (existente.CuentaId != solicitado.CuentaId ||

            existente.UsuarioId != solicitado.UsuarioId ||

            existente.Monto != solicitado.Monto ||

            existente.MetodoPago != solicitado.MetodoPago ||

            existente.Referencia != solicitado.Referencia ||

            existente.UltimosCuatro != solicitado.UltimosCuatro)

        {

            return Conflict(new { mensaje = "La clave ya se usó con otros datos de pago." });

        }

        return Ok(DatosPago(existente));

    }

    private static object DatosPago(Pago pago) => new

    {

        PagoId = pago.Id,

        pago.CuentaId,

        pago.Monto,

        pago.MetodoPago,

        pago.Estado,

        pago.ClaveIdempotencia

    };

    private sealed record SaldoCuenta(

        int Id,

        bool Abierta,

        decimal TotalCargos,

        decimal TotalPagos,

        decimal TotalReversos)

    {

        public decimal PagosNetos => TotalPagos - TotalReversos;

        public decimal Saldo => TotalCargos - PagosNetos;

    }

    public sealed class RegistrarPagoSolicitud

    {

        public decimal Monto { get; init; }

        public byte MetodoPago { get; init; }

        public string? Referencia { get; init; }

        public string? UltimosCuatro { get; init; }

        public Guid ClaveIdempotencia { get; init; }

    }

    public sealed class RegistrarReversoSolicitud

    {

        public decimal Monto { get; init; }

        public string? Motivo { get; init; }

    }

}