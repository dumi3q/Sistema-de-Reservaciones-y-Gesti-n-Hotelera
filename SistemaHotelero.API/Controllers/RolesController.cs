using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Data.SqlClient;

using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

/// <summary>Gestiona roles y asignaciones de permisos; las escrituras requieren un administrador activo en SQL.</summary>
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RolesController : ControllerBase

{

    private readonly HotelContext _contexto;

    public RolesController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpGet("Listar")]

    public async Task<IActionResult> Listar(CancellationToken cancellationToken)

    {

        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null) return rechazo;

        var roles = await _contexto.Roles

            .OrderBy(rol => rol.Nombre)

            .Select(rol => new

            {

                rol.Id,

                rol.Nombre,

                rol.Descripcion,

                rol.Activo

            })

            .ToListAsync(cancellationToken);

        return Ok(roles);

    }

    [HttpPost("Crear")]
    public Task<IActionResult> Crear(RolSolicitud solicitud, CancellationToken cancellationToken)
        => GuardarRolAsync(null, solicitud, cancellationToken);

    [HttpPut("Editar/{id:int}")]
    public Task<IActionResult> Editar(int id, RolSolicitud solicitud, CancellationToken cancellationToken)
        => GuardarRolAsync(id, solicitud, cancellationToken);

    private async Task<IActionResult> GuardarRolAsync(
        int? id, RolSolicitud solicitud, CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var rol = id is null
                ? new SistemaHotelero.Dominio.Entidades.Role { Activo = true }
                : await _contexto.Roles.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

            if (rol is null)
                return NotFound(new { mensaje = "No se encontró el rol." });

            var nombre = solicitud.Nombre.Trim();
            if (rol.Nombre?.Equals("Administrador", StringComparison.OrdinalIgnoreCase) == true
                && (!nombre.Equals("Administrador", StringComparison.Ordinal) || solicitud.Activo == false))
                return Conflict(new { mensaje = "El rol Administrador debe conservar su nombre y estar activo." });

            rol.Nombre = nombre;
            rol.Descripcion = solicitud.Descripcion?.Trim();
            rol.Activo = solicitud.Activo ?? rol.Activo;

            if (id is null)
            {
                _contexto.Roles.Add(rol);
                await _contexto.SaveChangesAsync(cancellationToken);
            }

            AuditoriaServicio.RegistrarExito(
                _contexto, User, id is null ? "CREAR" : "EDITAR", "Rol", rol.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(id is null ? 201 : 200,
                new { rol.Id, rol.Nombre, rol.Descripcion, rol.Activo });
        }
        catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe un rol con ese nombre." });
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    [HttpGet("{id:int}/Permisos")]
    public async Task<IActionResult> ConsultarPermisos(
        int id, CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;

        var permisosAsignados = await _contexto.Roles
            .AsNoTracking()
            .Where(rol => rol.Id == id)
            .Select(rol => rol.Permisos.Select(permiso => permiso.Id).ToList())
            .SingleOrDefaultAsync(cancellationToken);

        if (permisosAsignados is null)
            return NotFound(new { mensaje = "No se encontró el rol." });

        var permisos = await _contexto.Permisos
            .AsNoTracking()
            .OrderBy(permiso => permiso.Codigo)
            .Select(permiso => new
            {
                permiso.Id,
                permiso.Codigo,
                permiso.Descripcion,
                Asignado = permisosAsignados.Contains(permiso.Id)
            })
            .ToListAsync(cancellationToken);

        return Ok(permisos);
    }

    [HttpPut("{id:int}/Permisos")]
    public async Task<IActionResult> ActualizarPermisos(
        int id,
        [FromBody] ActualizarPermisosSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var rechazo = await VerificarAdministradorAsync(cancellationToken);
            if (rechazo is not null)
                return rechazo;

            var rol = await _contexto.Roles
                .Include(rol => rol.Permisos)
                .SingleOrDefaultAsync(rol => rol.Id == id, cancellationToken);

            if (rol is null)
                return NotFound(new { mensaje = "No se encontró el rol." });

            if (rol.Nombre.Equals("Administrador", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { mensaje = "Los permisos del rol Administrador están protegidos." });

            var permisoIds = solicitud.PermisoIds.Distinct().ToArray();
            var permisos = await _contexto.Permisos
                .Where(permiso => permisoIds.Contains(permiso.Id))
                .ToListAsync(cancellationToken);

            if (permisos.Count != permisoIds.Length)
                return BadRequest(new { mensaje = "Uno o más permisos no existen." });

            foreach (var permiso in rol.Permisos.Where(p => !permisoIds.Contains(p.Id)).ToList())
                rol.Permisos.Remove(permiso);

            var asignados = rol.Permisos.Select(permiso => permiso.Id).ToHashSet();
            foreach (var permiso in permisos.Where(p => !asignados.Contains(p.Id)))
                rol.Permisos.Add(permiso);

            AuditoriaServicio.RegistrarExito(_contexto, User, "ACTUALIZAR_PERMISOS", "Rol", rol.Id);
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

    public sealed class RolSolicitud
    {
        [Required, StringLength(50)]
        public string Nombre { get; set; } = string.Empty;

        [StringLength(200)]
        public string? Descripcion { get; set; }

        public bool? Activo { get; set; }
    }

    public sealed class ActualizarPermisosSolicitud
    {
        [Required]
        public int[] PermisoIds { get; set; } = null!;
    }
}
