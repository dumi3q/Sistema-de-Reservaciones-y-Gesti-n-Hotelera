using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Data;

using System.Security.Claims;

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

public class FacturaController : ControllerBase

{
     
    private const byte EstadoPagoAplicado = 1;

    private const byte EstadoFacturaEmitida = 1;
    private const byte EstadoFacturaAnulada = 2;

    private readonly HotelContext _contexto;

    public FacturaController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpGet("Listar")]
    [EndpointSummary("Lista las facturas del huésped conectado o las que puede consultar administración.")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken,
        [FromQuery] int? cuentaId = null,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamano = 20)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, cancellationToken);
        if (actor is null)
            return Forbid();

        var facturas = await _contexto.Facturas.AsNoTracking()
            .Where(item => (cuentaId == null || item.CuentaId == cuentaId)
                && (actor.EsAdministrador || item.Cuenta.Cliente.PersonaId == actor.PersonaId))
            .OrderByDescending(item => item.Id).Skip((pagina - 1) * tamano).Take(tamano)
            .Select(item => new
            {
                facturaId = item.Id, item.CuentaId, item.Numero,
                item.FechaEmisionUtc, item.Total, item.Estado
            }).ToListAsync(cancellationToken);
        return Ok(new { pagina, tamano, facturas });
    }

    [HttpPatch("{id:int}/Anular")]
    [EndpointSummary("Anula una factura y conserva el documento, su detalle y el motivo en auditoría.")]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    [ProducesResponseType(403)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Anular(int id, AnularFacturaSolicitud solicitud, CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId, ct);
        if (actor?.EsAdministrador != true)
            return Forbid();

        var motivo = solicitud.Motivo.Trim();
        if (motivo.Length == 0)
            return BadRequest(new { mensaje = "Indicá el motivo de anulación." });

        await using var transaccion = await _contexto.Database.BeginTransactionAsync(ct);
        var actualizadas = await _contexto.Facturas
            .Where(factura => factura.Id == id && factura.Estado == EstadoFacturaEmitida)
            .ExecuteUpdateAsync(cambio => cambio.SetProperty(factura => factura.Estado, EstadoFacturaAnulada), ct);

        if (actualizadas == 0)
        {
            return await _contexto.Facturas.AnyAsync(factura => factura.Id == id, ct)
                ? NoContent() : NotFound();
        }

        // Los documentos ya enviados conservan su registro. Se detienen los avisos pendientes.
        await _contexto.NotificacionesCorreos.Where(aviso => aviso.FacturaId == id
            && aviso.Estado == (byte)EstadoCorreo.Pendiente)
            .ExecuteUpdateAsync(cambio => cambio
                .SetProperty(aviso => aviso.Estado, (byte)EstadoCorreo.Fallido)
                .SetProperty(aviso => aviso.UltimoError, "Factura anulada."), ct);

        AuditoriaServicio.RegistrarExito(_contexto, User, "ANULAR", "Factura", id,
            JsonSerializer.Serialize(new { motivo }));
        await _contexto.SaveChangesAsync(ct);
        await transaccion.CommitAsync(ct);
        return NoContent();
    }

    public sealed record AnularFacturaSolicitud([Required, StringLength(250)] string Motivo);

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Consultar(int id, CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null)
            return Forbid();

        var factura = await _contexto.Facturas.AsNoTracking()
            .Include(item => item.DetalleFacturas)
            .SingleOrDefaultAsync(item => item.Id == id
                && (actor.EsAdministrador || item.Cuenta.Cliente.PersonaId == actor.PersonaId),
                cancellationToken);

        return factura is null
            ? NotFound(new { mensaje = "No se encontró la factura." })
            : Ok(DatosFactura(factura));
    }

    /// <summary>Descarga el documento únicamente si el usuario puede consultar esa misma factura.</summary>
    [HttpGet("{id:int}/Pdf")]
    public async Task<IActionResult> Pdf(int id, [FromServices] SistemaHotelero.Dominio.InterfazLN.IGeneradorFacturaPdf generador,
        CancellationToken ct)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, ct);
        if (actor is null) return Forbid();
        var factura = await _contexto.Facturas.AsNoTracking().Include(f => f.DetalleFacturas)
            .SingleOrDefaultAsync(f => f.Id == id && (actor.EsAdministrador || f.Cuenta.Cliente.PersonaId == actor.PersonaId), ct);
        if (factura is null) return NotFound(new { mensaje = "No se encontró la factura." });
        return File(generador.Generar(factura), "application/pdf", "Factura-" + factura.Numero + ".pdf");
    }

    [HttpPost("Cuenta/{cuentaId:int}/Emitir")]

    [ProducesResponseType(201)]

    [ProducesResponseType(200)]

    [ProducesResponseType(409)]

    public async Task<IActionResult> Emitir(

        int cuentaId,

        CancellationToken cancellationToken)

    {

        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)

            ?? User.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))

            return Unauthorized();

        var esAdministrador = await _contexto.Usuarios.AnyAsync(usuario =>

            usuario.Id == usuarioId &&

            usuario.Activo &&

            usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),

            cancellationToken);

        if (!esAdministrador)

            return Forbid();

        try

        {

            await using var transaccion = await _contexto.Database

                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var existente = await _contexto.Facturas

                .AsNoTracking()

                .Include(factura => factura.DetalleFacturas)

                .Where(factura => factura.CuentaId == cuentaId &&

                    factura.Estado == EstadoFacturaEmitida)

                .OrderBy(factura => factura.Id)

                .FirstOrDefaultAsync(cancellationToken);

            if (existente is not null)

                return Ok(DatosFactura(existente));

            var cuenta = await _contexto.Cuentas

                .Include(cuenta => cuenta.Reservacion)

                .Include(cuenta => cuenta.Cliente)

                    .ThenInclude(cliente => cliente.Persona)

                .Include(cuenta => cuenta.CargosCuenta)

                .SingleOrDefaultAsync(cuenta => cuenta.Id == cuentaId, cancellationToken);

            if (cuenta is null)

                return NotFound(new { mensaje = "No se encontró la cuenta." });

            if (cuenta.CargosCuenta.Count == 0)

                return Conflict(new { mensaje = "La cuenta no tiene cargos para facturar." });

            var totalCargos = cuenta.CargosCuenta.Sum(cargo => cargo.Total);

            var totalPagos = await _contexto.Pagos

                .Where(pago => pago.CuentaId == cuentaId &&

                    pago.Estado == EstadoPagoAplicado)

                .SumAsync(pago => (decimal?)pago.Monto, cancellationToken) ?? 0m;

            var totalReversos = await _contexto.ReversosPagos

                .Where(reverso => reverso.Pago.CuentaId == cuentaId &&

                    reverso.Pago.Estado == EstadoPagoAplicado)

                .SumAsync(reverso => (decimal?)reverso.Monto, cancellationToken) ?? 0m;

            var saldo = totalCargos - totalPagos + totalReversos;

            if (saldo != 0m)

            {

                return Conflict(new

                {

                    mensaje = "La cuenta debe tener saldo cero para emitir la factura.",

                    saldo

                });

            }

            if (cuenta.FechaCierreUtc is null)
            {
                if (cuenta.Estado != (byte)EstadoCuenta.Abierta)
                    return Conflict(new { mensaje = "La cuenta no está abierta." });

                if (cuenta.Tipo == (byte)TipoCuenta.Hospedaje &&
                    cuenta.Reservacion?.Estado != (byte)EstadoReservacion.Finalizada)
                    return Conflict(new { mensaje = "Complete el check-out antes de emitir la factura." });

                if (cuenta.Tipo == (byte)TipoCuenta.Consumo &&
                    await _contexto.PedidosRestaurantes.AnyAsync(
                        pedido => pedido.CuentaId == cuentaId && pedido.EstadoPedido < 6,
                        cancellationToken))
                    return Conflict(new { mensaje = "Hay pedidos que todavía están pendientes." });
            }

            var persona = cuenta.Cliente.Persona;

            var nombre = $"{persona.Nombres} {persona.Apellidos}".Trim();

            var documento = persona.NumeroDocumento?.Trim();

            var correo = persona.EmailContacto?.Trim();

            if (string.IsNullOrWhiteSpace(nombre) ||

                string.IsNullOrWhiteSpace(documento) ||

                string.IsNullOrWhiteSpace(correo) || correo.Length > 150)

            {

                return Conflict(new

                {

                    mensaje = "El cliente debe tener nombre, documento y correo para facturar."

                });

            }

            var numeracion = await _contexto.Database

                .SqlQuery<int>($"SELECT NEXT VALUE FOR dbo.SeqNumeroFactura AS [Value]")

                .ToListAsync(cancellationToken);

            var factura = new Factura

            {

                CuentaId = cuentaId,

                Numero = $"FAC-{numeracion.Single():D8}",

                FechaEmisionUtc = DateTime.UtcNow,

                TipoDocumentoReceptorId = persona.TipoDocumentoId,

                NombreReceptor = nombre,

                DocumentoReceptor = documento,

                EmailReceptor = correo,

                Subtotal = cuenta.CargosCuenta.Sum(cargo =>

                    cargo.Total + cargo.Descuento - cargo.Impuestos),

                Descuento = cuenta.CargosCuenta.Sum(cargo => cargo.Descuento),

                Impuestos = cuenta.CargosCuenta.Sum(cargo => cargo.Impuestos),

                Total = totalCargos,

                Estado = EstadoFacturaEmitida,

                DetalleFacturas = cuenta.CargosCuenta

                    .OrderBy(cargo => cargo.Id)

                    .Select(cargo => new DetalleFactura

                    {

                        CargoCuentaId = cargo.Id,

                        Descripcion = cargo.Concepto,

                        Cantidad = cargo.Cantidad,

                        PrecioUnitario = cargo.PrecioUnitario,

                        Descuento = cargo.Descuento,

                        Impuestos = cargo.Impuestos,

                        Total = cargo.Total

                    })

                    .ToList()

            };

            if (cuenta.FechaCierreUtc is null)
            {
                cuenta.Estado = (byte)EstadoCuenta.Cerrada;
                cuenta.FechaCierreUtc = factura.FechaEmisionUtc;
            }

            factura.NotificacionesCorreos.Add(new NotificacionesCorreo
            {
                ClienteId = cuenta.ClienteId,
                Tipo = (byte)TipoNotificacionCorreo.FacturaPagada,
                Destinatario = correo,
                Estado = (byte)EstadoCorreo.Pendiente,
                FechaCreacionUtc = factura.FechaEmisionUtc
            });

            _contexto.Facturas.Add(factura);

            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "EMITIR", "Factura", factura.Id);
            await _contexto.SaveChangesAsync(cancellationToken);

            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, DatosFactura(factura));

        }

        catch (Exception error) when (

            error is SqlException { Number: 1205 } ||

            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })

        {

            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a intentar." });

        }

    }

    private static object DatosFactura(Factura factura) => new

    {

        FacturaId = factura.Id,

        factura.CuentaId,

        factura.Numero,

        factura.FechaEmisionUtc,

        factura.TipoDocumentoReceptorId,

        factura.NombreReceptor,

        factura.DocumentoReceptor,

        factura.EmailReceptor,

        factura.Subtotal,

        factura.Descuento,

        factura.Impuestos,

        factura.Total,

        factura.Estado,

        Detalles = factura.DetalleFacturas.OrderBy(detalle => detalle.Id).Select(detalle => new

        {

            detalle.CargoCuentaId,

            detalle.Descripcion,

            detalle.Cantidad,

            detalle.PrecioUnitario,

            detalle.Descuento,

            detalle.Impuestos,

            detalle.Total

        }).ToList()

    };

}