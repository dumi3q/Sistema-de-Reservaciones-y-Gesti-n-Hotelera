using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.API.Controllers;

/// <summary>Expone la carta pública y las operaciones administrativas del catálogo persistido en HotelContext.</summary>
[ApiController]
[Authorize]
[Route("api/[controller]")]
public class PlatilloController : ControllerBase
{
    private readonly HotelContext _contexto;

    /// <summary>Recibe el contexto de persistencia registrado por la API.</summary>
    public PlatilloController(HotelContext contexto)
    {
        _contexto = contexto;
    }

    /// <summary>Carta pública de platillos activos; crear y modificar mantienen autorización administrativa.</summary>
    [AllowAnonymous]
    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var platillos = await _contexto.Platillos
            .AsNoTracking()
            .Where(platillo => platillo.Activo && platillo.Categoria.Activo)
            .OrderBy(platillo => platillo.CategoriaId)
            .ThenBy(platillo => platillo.Nombre)
            .Select(platillo => new
            {
                platillo.Id,
                platillo.CategoriaId,
                CategoriaNombre = platillo.Categoria.Nombre,
                platillo.Nombre,
                platillo.Descripcion,
                platillo.Precio,
                platillo.ImagenUrl,
                platillo.Disponible,
                platillo.TiempoPreparacionMinutos
            })
            .ToListAsync(cancellationToken);
        return Ok(platillos);
    }

    /// <summary>Valida la categoría y guarda un platillo para el administrador.</summary>
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        [FromBody] CrearPlatilloSolicitud datos,
        CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;
        var nombre = datos.Nombre?.Trim() ?? string.Empty;
        var descripcion = datos.Descripcion?.Trim() ?? string.Empty;
        var error = await ValidarDatosAsync(datos, nombre, descripcion, cancellationToken);
        if (error is not null)
        {
            return error;
        }
        var platillo = new Platillo
        {
            CategoriaId = datos.CategoriaId,
            Nombre = nombre,
            Descripcion = descripcion,
            Precio = datos.Precio,
            TiempoPreparacionMinutos = datos.TiempoPreparacionMinutos,
            Disponible = datos.Disponible ?? true,
            Activo = true
        };
        _contexto.Platillos.Add(platillo);
        try
        {
            await _contexto.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe un platillo con ese nombre en la categoría." });
        }
        return StatusCode(201, new
        {
            platillo.Id,
            platillo.CategoriaId,
            platillo.Nombre,
            platillo.Precio,
            platillo.Disponible
        });
    }

    /// <summary>Modifica el catálogo administrativo sin aceptar precios inválidos.</summary>
    [HttpPut("Modificar/{id:int}")]
    public async Task<IActionResult> Modificar(
        int id,
        [FromBody] CrearPlatilloSolicitud datos,
        CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;
        var platillo = await _contexto.Platillos
            .FirstOrDefaultAsync(p => p.Id == id && p.Activo, cancellationToken);
        if (platillo is null)
        {
            return NotFound(new { mensaje = "No se encontró el platillo activo." });
        }
        var nombre = datos.Nombre?.Trim() ?? string.Empty;
        var descripcion = datos.Descripcion?.Trim() ?? string.Empty;
        var error = await ValidarDatosAsync(datos, nombre, descripcion, cancellationToken);
        if (error is not null)
        {
            return error;
        }
        platillo.CategoriaId = datos.CategoriaId;
        platillo.Disponible = datos.Disponible ?? platillo.Disponible;
        platillo.Nombre = nombre;
        platillo.Descripcion = descripcion;
        platillo.Precio = datos.Precio;
        platillo.TiempoPreparacionMinutos = datos.TiempoPreparacionMinutos;
        try
        {
            await _contexto.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe un platillo con ese nombre en la categoría." });
        }
        return Ok(new
        {
            platillo.Id,
            platillo.CategoriaId,
            platillo.Nombre,
            platillo.Descripcion,
            platillo.Precio,
            platillo.Disponible,
            platillo.TiempoPreparacionMinutos
        });
    }

    /// <summary>Permite al administrador retirar o habilitar un platillo de la carta.</summary>
    [HttpPatch("Disponibilidad/{id:int}")]
    public async Task<IActionResult> CambiarDisponibilidad(
        int id, [FromQuery] bool disponible, CancellationToken cancellationToken)
    {
        var rechazo = await VerificarAdministradorAsync(cancellationToken);
        if (rechazo is not null)
            return rechazo;
        var platillo = await _contexto.Platillos
            .SingleOrDefaultAsync(item => item.Id == id && item.Activo, cancellationToken);
        if (platillo is null)
            return NotFound(new { mensaje = "No se encontró el platillo activo." });
        platillo.Disponible = disponible;
        await _contexto.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    /// <summary>Comprueba que el usuario siga activo y conserve el rol administrador.</summary>
    private async Task<IActionResult?> VerificarAdministradorAsync(CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        return actor?.EsAdministrador == true ? null : Forbid();
    }

    /// <summary>Revisa nombre, descripción, importe y categoría antes de persistir.</summary>
    private async Task<IActionResult?> ValidarDatosAsync(
        CrearPlatilloSolicitud datos,
        string nombre,
        string descripcion,
        CancellationToken cancellationToken)
    {
        if (nombre.Length == 0 || nombre.Length > 100 ||
            descripcion.Length == 0 || descripcion.Length > 500)
        {
            return BadRequest(new
            {
                mensaje = "Ingresa un nombre de hasta 100 caracteres y una descripción de hasta 500."
            });
        }
        if (datos.Precio <= 0 || datos.Precio > 9999999999999999.99m ||
            decimal.Round(datos.Precio, 2) != datos.Precio ||
            datos.TiempoPreparacionMinutos <= 0)
        {
            return BadRequest(new
            {
                mensaje = "Ingresa un precio positivo con hasta dos decimales y un tiempo mayor que cero."
            });
        }
        var categoriaActiva = await _contexto.CategoriasPlatillos
            .AnyAsync(categoria => categoria.Id == datos.CategoriaId && categoria.Activo,
                cancellationToken);
        if (!categoriaActiva)
        {
            return BadRequest(new { mensaje = "Selecciona una categoría activa." });
        }
        return null;
    }
    public sealed record CrearPlatilloSolicitud(
        int CategoriaId,
        string? Nombre,
        string? Descripcion,
        decimal Precio,
        short TiempoPreparacionMinutos,
        bool? Disponible = null);
}
