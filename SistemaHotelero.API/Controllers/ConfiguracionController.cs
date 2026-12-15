using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
/// <summary>Edita únicamente parámetros operativos permitidos; los grupos se guardan con comprobación de versión y auditoría.</summary>
public class ConfiguracionController : ControllerBase
{
    private static readonly string[] ClavesEditables =
    [
        "HoraCheckOut", "RecargoLateCheckOutPorHora", "PrefijoReserva",
        "HorasExpiracionPendiente", "AnticipoTipo", "AnticipoValor"
    ];

    private static readonly string[] ClavesVisibles =
        [.. ClavesEditables, "HoraCheckIn", "ZonaHoraria", "Moneda"];

    private readonly HotelContext _contexto;

    public ConfiguracionController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var (rechazo, _) = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var configuraciones = await _contexto.Configuracions
            .AsNoTracking()
            .Where(configuracion => ClavesVisibles.Contains(configuracion.Clave))
            .OrderBy(configuracion => configuracion.Clave)
            .ToListAsync(cancellationToken);

        return Ok(configuraciones.Select(configuracion => new
        {
            configuracion.Clave,
            configuracion.Valor,
            configuracion.Descripcion,
            Editable = ClavesEditables.Contains(
                configuracion.Clave, StringComparer.OrdinalIgnoreCase)
        }));
    }

    [HttpPut("Editar/{clave}")]
    public async Task<IActionResult> Editar(
        string clave,
        [FromBody] EditarConfiguracionSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var (rechazo, usuarioId) = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var claveEditable = Array.Find(ClavesEditables,
                actual => actual.Equals(clave, StringComparison.OrdinalIgnoreCase));

            if (claveEditable is null)
                return BadRequest(new { mensaje = "Este parámetro no se puede editar aquí." });

            var valor = solicitud.Valor.Trim();
            var error = ValidarValor(claveEditable, valor);

            if (error is not null)
                return BadRequest(new { mensaje = error });

            var configuracion = await _contexto.Configuracions
                .SingleOrDefaultAsync(item => item.Clave == claveEditable, cancellationToken);

            if (configuracion is null)
                return NotFound(new { mensaje = "No se encontró el parámetro en la base de datos." });

            configuracion.Valor = valor;

            _contexto.Auditoria.Add(new Auditorium
            {
                UsuarioId = usuarioId,
                Accion = "EDITAR",
                Entidad = "Configuracion",
                EntidadId = configuracion.Clave,
                FechaUtc = DateTime.UtcNow,
                Resultado = 1
            });

            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return NoContent();
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    /// <summary>Guarda los parámetros revisados en una sola transacción para evitar cambios parciales en el anticipo.</summary>
    [HttpPut("GuardarGrupo")]
    public async Task<IActionResult> GuardarGrupo([FromBody] GrupoConfiguracionSolicitud solicitud, CancellationToken cancellationToken)
    {
        if (solicitud.Cambios.Any(c => c is null))
            return BadRequest(new { mensaje = "Los cambios no pueden contener elementos vacíos." });
        if (solicitud.Cambios.Select(c => c.Clave).Distinct(StringComparer.OrdinalIgnoreCase).Count() != solicitud.Cambios.Length)
            return BadRequest(new { mensaje = "No repitás parámetros dentro del mismo cambio." });
        try
        {
            await using var transaccion = await _contexto.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            var (rechazo, usuarioId) = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null) return rechazo;
            var pendientes = new List<(Configuracion Entidad, string Valor)>();
            foreach (var cambio in solicitud.Cambios)
            {
                var clave = Array.Find(ClavesEditables, item => item.Equals(cambio.Clave, StringComparison.OrdinalIgnoreCase));
                if (clave is null) return BadRequest(new { mensaje = "Uno de los parámetros no se puede editar aquí." });
                var valor = cambio.Valor.Trim();
                var error = ValidarValor(clave, valor);
                if (error is not null) return BadRequest(new { mensaje = error });
                var entidad = await _contexto.Configuracions.SingleOrDefaultAsync(c => c.Clave == clave, cancellationToken);
                if (entidad is null) return NotFound(new { mensaje = "No se encontró un parámetro solicitado." });
                if (entidad.Valor != cambio.ValorEsperado) return Conflict(new { mensaje = "La configuración cambió desde que la consultaste. Actualizá antes de guardar." });
                pendientes.Add((entidad, valor));
            }
            foreach (var cambio in pendientes)
            {
                cambio.Entidad.Valor = cambio.Valor;
                _contexto.Auditoria.Add(new Auditorium { UsuarioId = usuarioId, Accion = "EDITAR", Entidad = "Configuracion", EntidadId = cambio.Entidad.Clave, FechaUtc = DateTime.UtcNow, Resultado = 1 });
            }
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return NoContent();
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        { return Conflict(new { mensaje = "Hubo otra operación simultánea. Actualizá la configuración." }); }
    }

    /// <summary>Lista acotada de parámetros; nunca acepta secretos ni claves ajenas al catálogo permitido.</summary>
    public sealed class GrupoConfiguracionSolicitud
    {
        [Required, MinLength(1), MaxLength(6)]
        public CambioConfiguracionSolicitud[] Cambios { get; set; } = [];
    }

    /// <summary>Incluye el valor visto por el administrador para detectar otra edición anterior.</summary>
    public sealed class CambioConfiguracionSolicitud
    {
        [Required, StringLength(100)]
        public string Clave { get; set; } = string.Empty;
        [Required, StringLength(500)]
        public string Valor { get; set; } = string.Empty;
        [Required, StringLength(500)]
        public string ValorEsperado { get; set; } = string.Empty;
    }

    private async Task<(IActionResult? Rechazo, int UsuarioId)> VerificarAdministradorAsync(
        CancellationToken cancellationToken)
    {
        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))
            return (Unauthorized(), 0);

        var ahora = DateTime.UtcNow;
        var esAdministrador = await _contexto.Usuarios.AnyAsync(
            usuario => usuario.Id == usuarioId
                && usuario.Activo
                && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= ahora)
                && usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
            cancellationToken);

        return esAdministrador ? (null, usuarioId) : (Forbid(), usuarioId);
    }

    private static string? ValidarValor(string clave, string valor)
    {
        var esNumero = decimal.TryParse(
            valor, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var numero);

        return clave switch
        {
            "HoraCheckOut" when !TimeOnly.TryParseExact(
                valor, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)
                => "Ingresá una hora en formato HH:mm, por ejemplo 12:00.",

            "RecargoLateCheckOutPorHora" when !esNumero || numero < 0
                || numero > 9999999999999999.99m || Math.Round(numero, 2) != numero
                => "Ingresá un monto válido, mayor o igual a cero y con hasta dos decimales.",

            "PrefijoReserva" when valor.Length is < 1 or > 12
                || !valor.All(caracter => char.IsAsciiLetterOrDigit(caracter) || caracter == '-')
                => "Ingresá un prefijo de 1 a 12 caracteres con letras, números o guiones.",

            "HorasExpiracionPendiente" when !esNumero || numero <= 0
                || (double)numero > (DateTime.MaxValue.AddDays(-1) - DateTime.UtcNow).TotalHours
                => "Ingresá una cantidad de horas mayor que cero dentro del rango de fechas permitido.",

            "AnticipoTipo" when valor != "Porcentaje" && valor != "PrimeraNoche"
                => "Elegí Porcentaje o PrimeraNoche.",

            "AnticipoValor" when !esNumero || numero is < 0 or > 100
                => "Ingresá un porcentaje entre 0 y 100.",

            _ => null
        };
    }

    public sealed class EditarConfiguracionSolicitud
    {
        [Required]
        [StringLength(500)]
        public string Valor { get; set; } = string.Empty;
    }
}
