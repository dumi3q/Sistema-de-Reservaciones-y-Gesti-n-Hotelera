using System.ComponentModel.DataAnnotations;
using System.Data;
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
public class ImpuestoController : ControllerBase
{
    private readonly HotelContext _contexto;

    public ImpuestoController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var rechazo = await ValidarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var impuestos = await _contexto.Impuestos.AsNoTracking()
            .OrderBy(impuesto => impuesto.Ambito).ThenByDescending(impuesto => impuesto.VigenteDesde)
            .Select(impuesto => new
            {
                impuesto.Id, impuesto.Nombre, impuesto.Ambito, impuesto.Porcentaje,
                impuesto.VigenteDesde, impuesto.VigenteHasta, impuesto.Activo
            })
            .ToListAsync(cancellationToken);

        return Ok(impuestos);
    }

    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        ImpuestoSolicitud solicitud, CancellationToken cancellationToken)
    {
        if (solicitud.VigenteDesde == default || solicitud.VigenteHasta < solicitud.VigenteDesde
            || Math.Round(solicitud.Porcentaje, 2) != solicitud.Porcentaje)
            return BadRequest(new { mensaje = "Revisá la vigencia y usá hasta dos decimales en el porcentaje." });

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await ValidarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var fin = solicitud.VigenteHasta ?? DateOnly.MaxValue;
            var superposicion = await _contexto.Impuestos.AnyAsync(
                impuesto => impuesto.Activo && impuesto.Ambito == solicitud.Ambito
                    && impuesto.VigenteDesde <= fin
                    && (impuesto.VigenteHasta == null || impuesto.VigenteHasta >= solicitud.VigenteDesde),
                cancellationToken);

            if (superposicion)
                return Conflict(new { mensaje = "Ya hay un impuesto activo de ese ámbito en las fechas indicadas." });

            var nuevo = new Impuesto
            {
                Nombre = solicitud.Nombre.Trim(),
                Ambito = solicitud.Ambito,
                Porcentaje = solicitud.Porcentaje,
                VigenteDesde = solicitud.VigenteDesde,
                VigenteHasta = solicitud.VigenteHasta,
                Activo = true
            };

            _contexto.Impuestos.Add(nuevo);
            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "Impuesto", nuevo.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, new { nuevo.Id, nuevo.Nombre, nuevo.Ambito, nuevo.Porcentaje });
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a consultar los impuestos." });
        }
    }

    [HttpPatch("{id:int}/CerrarVigencia")]
    public async Task<IActionResult> CerrarVigencia(
        int id, [FromQuery] DateOnly hasta, CancellationToken cancellationToken)
    {
        if (hasta < AccesoOperaciones.HoyHotel())
            return BadRequest(new { mensaje = "La fecha de cierre debe ser hoy o posterior." });

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await ValidarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var impuesto = await _contexto.Impuestos
                .SingleOrDefaultAsync(item => item.Id == id && item.Activo, cancellationToken);
            if (impuesto is null)
                return NotFound();

            if (hasta < impuesto.VigenteDesde || impuesto.VigenteHasta < hasta)
                return BadRequest(new { mensaje = "La fecha debe estar dentro de la vigencia actual." });

            impuesto.VigenteHasta = hasta;
            AuditoriaServicio.RegistrarExito(_contexto, User, "CERRAR_VIGENCIA", "Impuesto", id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return NoContent();
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otro movimiento simultáneo. Volvé a consultar el impuesto." });
        }
    }

    private async Task<IActionResult?> ValidarAdministradorAsync(CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        return actor?.EsAdministrador == true ? null : Forbid();
    }

    public sealed class ImpuestoSolicitud
    {
        [Required, StringLength(60)]
        public string Nombre { get; set; } = string.Empty;

        [Range(1, 2)]
        public byte Ambito { get; set; }

        [Range(typeof(decimal), "0", "100")]
        public decimal Porcentaje { get; set; }

        public DateOnly VigenteDesde { get; set; }
        public DateOnly? VigenteHasta { get; set; }
    }
}
