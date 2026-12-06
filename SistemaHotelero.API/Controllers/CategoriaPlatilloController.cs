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
public class CategoriaPlatilloController : ControllerBase
{
    private readonly HotelContext _contexto;

    public CategoriaPlatilloController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var categorias = await _contexto.CategoriasPlatillos.AsNoTracking()
            .Where(categoria => categoria.Activo)
            .OrderBy(categoria => categoria.Orden)
            .ThenBy(categoria => categoria.Nombre)
            .Select(categoria => new { categoria.Id, categoria.Nombre, categoria.Descripcion, categoria.Orden })
            .ToListAsync(cancellationToken);

        return Ok(categorias);
    }

    [HttpPost("Crear")]
    public Task<IActionResult> Crear(
        CategoriaSolicitud solicitud, CancellationToken cancellationToken)
        => GuardarAsync(null, solicitud, cancellationToken);

    [HttpPut("Editar/{id:int}")]
    public Task<IActionResult> Editar(
        int id, CategoriaSolicitud solicitud, CancellationToken cancellationToken)
        => GuardarAsync(id, solicitud, cancellationToken);

    private async Task<IActionResult> GuardarAsync(
        int? id, CategoriaSolicitud solicitud, CancellationToken cancellationToken)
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

            var categoria = id is null
                ? new CategoriasPlatillo { Activo = true }
                : await _contexto.CategoriasPlatillos.FindAsync([id.Value], cancellationToken);

            if (categoria is null)
                return NotFound(new { mensaje = "No se encontró la categoría." });

            categoria.Nombre = solicitud.Nombre.Trim();
            categoria.Descripcion = solicitud.Descripcion?.Trim();
            categoria.Orden = solicitud.Orden;

            if (id is null)
            {
                _contexto.CategoriasPlatillos.Add(categoria);
                await _contexto.SaveChangesAsync(cancellationToken);
            }

            AuditoriaServicio.RegistrarExito(
                _contexto, User, id is null ? "CREAR" : "EDITAR", "CategoriaPlatillo", categoria.Id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(id is null ? 201 : 200,
                new { categoria.Id, categoria.Nombre, categoria.Descripcion, categoria.Orden });
        }
        catch (DbUpdateException error) when (
            error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe una categoría con ese nombre." });
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }

    public sealed class CategoriaSolicitud
    {
        [Required, StringLength(60)]
        public string Nombre { get; set; } = string.Empty;

        [StringLength(200)]
        public string? Descripcion { get; set; }

        public int Orden { get; set; }
    }
}
