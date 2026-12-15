using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;

namespace SistemaHotelero.API.Controllers;

/// <summary>Consulta la bitácora real con filtros y paginación; no permite modificar o borrar eventos.</summary>
[ApiController, Authorize, Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AuditoriaController(HotelContext contexto) : ControllerBase
{
    /// <summary>Aplica todos los filtros antes de contar y paginar. Las fechas incluyen el último día local indicado.</summary>
    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken,
        [FromQuery, StringLength(100)] string? entidad = null,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamanoPagina = 20,
        [FromQuery, StringLength(100)] string? buscar = null,
        [FromQuery, StringLength(50)] string? accion = null,
        [FromQuery, Range(1, 3)] byte? resultado = null,
        [FromQuery] DateOnly? desde = null, [FromQuery] DateOnly? hasta = null)
    {
        var id = AccesoOperaciones.ObtenerUsuarioId(User);
        if (id is null) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(contexto, id.Value, cancellationToken);
        if (actor?.EsAdministrador != true) return Forbid();
        if (desde.HasValue != hasta.HasValue)
            return BadRequest(new { mensaje = "Indicá ambas fechas del período." });
        if (desde is DateOnly fechaDesde && hasta is DateOnly fechaHasta
            && (fechaDesde == default || fechaHasta < fechaDesde || fechaHasta == DateOnly.MaxValue || fechaHasta.DayNumber - fechaDesde.DayNumber >= 366))
            return BadRequest(new { mensaje = "Elegí un período de 1 a 366 días." });
        var consulta = contexto.Auditoria.AsNoTracking();
        if (desde is DateOnly inicio && hasta is DateOnly final)
        {
            var zona = AccesoOperaciones.ZonaHotel();
            var inicioUtc = TimeZoneInfo.ConvertTimeToUtc(inicio.ToDateTime(TimeOnly.MinValue), zona);
            var finUtc = TimeZoneInfo.ConvertTimeToUtc(final.AddDays(1).ToDateTime(TimeOnly.MinValue), zona);
            consulta = consulta.Where(r => r.FechaUtc >= inicioUtc && r.FechaUtc < finUtc);
        }
        if (!string.IsNullOrWhiteSpace(entidad)) { var valor = entidad.Trim(); consulta = consulta.Where(r => r.Entidad == valor); }
        if (!string.IsNullOrWhiteSpace(accion)) { var valor = accion.Trim(); consulta = consulta.Where(r => r.Accion == valor); }
        if (resultado is byte valorResultado) consulta = consulta.Where(r => r.Resultado == valorResultado);
        if (!string.IsNullOrWhiteSpace(buscar))
        {
            var texto = buscar.Trim();
            consulta = consulta.Where(r => r.Accion.Contains(texto) || r.Entidad.Contains(texto)
                || (r.EntidadId != null && r.EntidadId.Contains(texto))
                || (r.Usuario != null && r.Usuario.NombreUsuario.Contains(texto)));
        }
        var total = await consulta.CountAsync(cancellationToken);
        var registros = await consulta.OrderByDescending(r => r.FechaUtc).ThenByDescending(r => r.Id)
            .Skip((pagina - 1) * tamanoPagina).Take(tamanoPagina)
            .Select(r => new
            {
                r.Id,
                r.UsuarioId,
                NombreUsuario = r.Usuario == null ? null : r.Usuario.NombreUsuario,
                r.Accion,
                r.Entidad,
                r.EntidadId,
                r.FechaUtc,
                r.Resultado,
                r.DatosNoSensibles
            }).ToListAsync(cancellationToken);
        var entidades = await contexto.Auditoria.AsNoTracking().Select(r => r.Entidad).Distinct().OrderBy(e => e).Take(100).ToListAsync(cancellationToken);
        var acciones = await contexto.Auditoria.AsNoTracking().Select(r => r.Accion).Distinct().OrderBy(a => a).Take(100).ToListAsync(cancellationToken);
        // datetime2 no conserva la zona: el JSON identifica UTC para que la web convierta correctamente a hora del hotel.
        var eventosUtc = registros.Select(r => new
        {
            r.Id,
            r.UsuarioId,
            r.NombreUsuario,
            r.Accion,
            r.Entidad,
            r.EntidadId,
            FechaUtc = DateTime.SpecifyKind(r.FechaUtc, DateTimeKind.Utc),
            r.Resultado,
            r.DatosNoSensibles
        });
        return Ok(new { pagina, tamanoPagina, total, registros = eventosUtc, entidades, acciones });
    }
}
