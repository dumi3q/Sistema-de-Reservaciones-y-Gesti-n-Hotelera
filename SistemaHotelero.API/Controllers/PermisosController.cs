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
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class PermisosController : ControllerBase
{
    private readonly HotelContext _contexto;

    public PermisosController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        var puedeListar = await _contexto.Usuarios.AnyAsync(usuario =>
            usuario.Id == usuarioId.Value && usuario.Activo
                && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= DateTime.UtcNow) &&
            usuario.Rols.Any(rol => rol.Activo && (rol.Nombre == "Administrador"
                || rol.Permisos.Any(permiso => permiso.Codigo == "PRUEBA.LISTAR"))),
            cancellationToken);

        if (!puedeListar)
            return Forbid();

        var permisos = await _contexto.Permisos.AsNoTracking()
            .OrderBy(permiso => permiso.Codigo)
            .Select(permiso => new { permiso.Id, permiso.Codigo, permiso.Descripcion })
            .ToListAsync(cancellationToken);

        return Ok(permisos);
    }

    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(PermisoSolicitud solicitud, CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();

        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
            if (actor is null || !actor.EsAdministrador)
                return Forbid();

            var permiso = new Permiso
            {
                Codigo = solicitud.Codigo.Trim().ToUpperInvariant(),
                Descripcion = solicitud.Descripcion.Trim()
            };

            _contexto.Permisos.Add(permiso);
            await _contexto.SaveChangesAsync(cancellationToken);
            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "Permiso", permiso.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(201, new { permiso.Id, permiso.Codigo, permiso.Descripcion });
        }
        catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe un permiso con ese código." });
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    public sealed class PermisoSolicitud
    {
        [Required, StringLength(100)]
        public string Codigo { get; set; } = string.Empty;

        [Required, StringLength(200)]
        public string Descripcion { get; set; } = string.Empty;
    }
}
