using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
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
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
/// <summary>Administra cuentas con validación del administrador vigente y transacciones para conservar el acceso al sistema.</summary>
public class UsuariosController : ControllerBase
{
    private readonly HotelContext _contexto;

    public UsuariosController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(
        CancellationToken cancellationToken,
        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,
        [FromQuery, Range(1, 100)] int tamanoPagina = 20,
        [FromQuery, StringLength(100)] string? buscar = null,
        [FromQuery] bool soloActivos = false)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var texto = buscar?.Trim();
        var consulta = _contexto.Usuarios.AsNoTracking()
            .Where(usuario => !soloActivos || usuario.Activo);
        if (!string.IsNullOrEmpty(texto))
            consulta = consulta.Where(usuario => usuario.NombreUsuario.Contains(texto)
                || usuario.Email.Contains(texto) || usuario.Persona.Nombres.Contains(texto)
                || usuario.Persona.Apellidos.Contains(texto));
        var total = await consulta.CountAsync(cancellationToken);
        var usuarios = await consulta
            .OrderBy(usuario => usuario.NombreUsuario)
            .ThenBy(usuario => usuario.Id)
            .Skip((pagina - 1) * tamanoPagina)
            .Take(tamanoPagina)
            .Select(usuario => new
            {
                usuario.Id,
                usuario.PersonaId,
                usuario.NombreUsuario,
                usuario.Email,
                NombreCompleto = usuario.Persona.Nombres + " " + usuario.Persona.Apellidos,
                usuario.Activo,
                Roles = usuario.Rols
                    .OrderBy(rol => rol.Nombre)
                    .Select(rol => new { rol.Id, rol.Nombre, rol.Activo })
                    .ToList()
            })
            .ToListAsync(cancellationToken);

        return Ok(new { pagina, tamanoPagina, total, usuarios });
    }

    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        [FromBody] CrearUsuarioSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var rolIds = solicitud.RolIds.Distinct().ToArray();

            if ((solicitud.PersonaId is null) == (solicitud.NuevaPersona is null))
                return BadRequest(new { mensaje = "Elegí una persona existente o completá los datos de una nueva persona." });

            Persona? persona;
            if (solicitud.PersonaId is int personaId)
            {
                persona = await _contexto.Personas.SingleOrDefaultAsync(p => p.Id == personaId, cancellationToken);
                if (persona is null)
                    return NotFound(new { mensaje = "No se encontró la persona indicada." });
                if (await _contexto.Usuarios.AnyAsync(u => u.PersonaId == personaId, cancellationToken))
                    return Conflict(new { mensaje = "La persona ya tiene una cuenta de usuario." });
            }
            else
            {
                var nueva = solicitud.NuevaPersona!;
                persona = new Persona
                {
                    Nombres = nueva.Nombres.Trim(),
                    Apellidos = nueva.Apellidos.Trim(),
                    Telefono = string.IsNullOrWhiteSpace(nueva.Telefono) ? null : nueva.Telefono.Trim(),
                    EmailContacto = solicitud.Email.Trim()
                };
            }

            var roles = await _contexto.Roles
                .Where(rol => rol.Activo && rolIds.Contains(rol.Id))
                .ToListAsync(cancellationToken);

            if (roles.Count != rolIds.Length)
                return BadRequest(new { mensaje = "Elegí únicamente roles activos que existan." });

            var usuario = new Usuario
            {
                Persona = persona,
                NombreUsuario = solicitud.NombreUsuario.Trim(),
                Email = solicitud.Email.Trim(),
                Activo = true,
                Rols = roles
            };

            usuario.PasswordHash = new PasswordHasher<Usuario>()
                .HashPassword(usuario, solicitud.Contrasena);

            _contexto.Usuarios.Add(usuario);
            await _contexto.SaveChangesAsync(cancellationToken);

            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "Usuario", usuario.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(StatusCodes.Status201Created, new
            {
                usuario.Id,
                usuario.PersonaId,
                usuario.NombreUsuario,
                usuario.Email,
                usuario.Activo,
                Roles = roles.Select(rol => new { rol.Id, rol.Nombre, rol.Activo })
            });
        }
        catch (DbUpdateException error) when (
            error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "La persona, el nombre de usuario o el correo ya está registrado." });
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    [HttpPut("Editar/{id:int}")]
    public async Task<IActionResult> Editar(
        int id,
        [FromBody] EditarUsuarioSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var usuario = await _contexto.Usuarios
                .Include(usuario => usuario.Rols)
                .SingleOrDefaultAsync(usuario => usuario.Id == id, cancellationToken);

            if (usuario is null)
                return NotFound(new { mensaje = "No se encontró el usuario." });

            var rolIds = solicitud.RolIds.Distinct().ToArray();
            var existentes = usuario.Rols.Select(rol => rol.Id).ToArray();
            var roles = await _contexto.Roles
                .Where(rol => rolIds.Contains(rol.Id) && (rol.Activo || existentes.Contains(rol.Id)))
                .ToListAsync(cancellationToken);

            if (roles.Count != rolIds.Length)
                return BadRequest(new { mensaje = "Elegí únicamente roles activos que existan." });

            var quitaRolAdministrador = usuario.Rols
                .Any(rol => rol.Activo && rol.Nombre == "Administrador")
                && roles.All(rol => rol.Nombre != "Administrador");

            if (quitaRolAdministrador)
            {
                var ahora = DateTime.UtcNow;
                var quedaOtroAdministrador = await _contexto.Usuarios.AnyAsync(
                    otro => otro.Id != id
                        && otro.Activo
                        && (otro.BloqueadoHastaUtc == null || otro.BloqueadoHastaUtc <= ahora)
                        && otro.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
                    cancellationToken);

                if (!quedaOtroAdministrador)
                    return Conflict(new { mensaje = "Debe quedar al menos un administrador activo." });
            }

            usuario.NombreUsuario = solicitud.NombreUsuario.Trim();
            usuario.Email = solicitud.Email.Trim();

            foreach (var rol in usuario.Rols.Where(rol => !rolIds.Contains(rol.Id)).ToList())
                usuario.Rols.Remove(rol);

            var rolesActuales = usuario.Rols.Select(rol => rol.Id).ToHashSet();
            foreach (var rol in roles.Where(rol => !rolesActuales.Contains(rol.Id)))
                usuario.Rols.Add(rol);

            AuditoriaServicio.RegistrarExito(_contexto, User, "EDITAR", "Usuario", usuario.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return NoContent();
        }
        catch (DbUpdateException error) when (
            error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "El nombre de usuario o el correo ya está registrado." });
        }
        catch (Exception error) when (
            error is SqlException { Number: 1205 } ||
            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    public sealed class EditarUsuarioSolicitud
    {
        [Required]
        [StringLength(50)]
        public string NombreUsuario { get; set; } = string.Empty;

        [Required]
        [EmailAddress]
        [StringLength(150)]
        public string Email { get; set; } = string.Empty;

        [Required]
        [MinLength(1)]
        public int[] RolIds { get; set; } = [];
    }

    [HttpPatch("Estado/{id:int}")]
    public async Task<IActionResult> CambiarEstado(
        int id, [FromBody] CambiarEstadoSolicitud solicitud, CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var usuario = await _contexto.Usuarios.Include(item => item.Rols)
                .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
            if (usuario is null)
                return NotFound();

            var activo = solicitud.Activo.GetValueOrDefault();
            if (usuario.Activo == activo)
                return NoContent();

            var ahora = DateTime.UtcNow;
            if (!activo)
            {
                if (usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador")
                    && !await _contexto.Usuarios.AnyAsync(otro => otro.Id != id && otro.Activo
                        && (otro.BloqueadoHastaUtc == null || otro.BloqueadoHastaUtc <= ahora)
                        && otro.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
                        cancellationToken))
                    return Conflict(new { mensaje = "Debe quedar al menos un administrador activo." });

                await _contexto.RefreshTokens
                    .Where(token => token.UsuarioId == id && token.FechaRevocacionUtc == null)
                    .ExecuteUpdateAsync(cambios => cambios
                        .SetProperty(token => token.FechaRevocacionUtc, ahora)
                        .SetProperty(token => token.MotivoRevocacion, "Cuenta desactivada"),
                        cancellationToken);
            }

            usuario.Activo = activo;
            AuditoriaServicio.RegistrarExito(_contexto, User, activo ? "ACTIVAR" : "DESACTIVAR", "Usuario", id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return NoContent();
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    public sealed class CambiarEstadoSolicitud
    {
        [Required]
        public bool? Activo { get; set; }
    }

    private async Task<IActionResult?> VerificarAdministradorAsync(CancellationToken cancellationToken)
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

    /// <summary>Busca personas sin cuenta, sin exponer documentos ni obligar al formulario a inventar un identificador.</summary>
    [HttpGet("PersonasDisponibles")]
    public async Task<IActionResult> PersonasDisponibles(CancellationToken cancellationToken,
        [FromQuery, StringLength(100)] string buscar = "",
        [FromQuery, Range(1, int.MaxValue / 20)] int pagina = 1)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null) return rechazo;
        var texto = buscar.Trim();
        var consulta = _contexto.Personas.AsNoTracking().Where(p => p.Usuario == null);
        if (texto.Length > 0) consulta = consulta.Where(p => p.Nombres.Contains(texto) || p.Apellidos.Contains(texto));
        var total = await consulta.CountAsync(cancellationToken);
        var personas = await consulta.OrderBy(p => p.Nombres).ThenBy(p => p.Id).Skip((pagina - 1) * 20).Take(20)
            .Select(p => new { p.Id, p.Nombres, p.Apellidos }).ToListAsync(cancellationToken);
        return Ok(new { pagina, total, personas });
    }

    /// <summary>Datos mínimos de una persona nueva; se guarda junto a su cuenta en la misma transacción.</summary>
    public sealed class NuevaPersonaSolicitud
    {
        [Required, StringLength(100)]
        public string Nombres { get; set; } = string.Empty;
        [Required, StringLength(100)]
        public string Apellidos { get; set; } = string.Empty;
        [StringLength(30)]
        public string? Telefono { get; set; }
    }

    public sealed class CrearUsuarioSolicitud
    {
        [Range(1, int.MaxValue)]
        public int? PersonaId { get; set; }

        public NuevaPersonaSolicitud? NuevaPersona { get; set; }

        [Required]
        [StringLength(50)]
        public string NombreUsuario { get; set; } = string.Empty;

        [Required]
        [EmailAddress]
        [StringLength(150)]
        public string Email { get; set; } = string.Empty;

        [Required]
        [StringLength(128, MinimumLength = 12)]
        public string Contrasena { get; set; } = string.Empty;

        [Required]
        [MinLength(1)]
        public int[] RolIds { get; set; } = [];
    }
}
