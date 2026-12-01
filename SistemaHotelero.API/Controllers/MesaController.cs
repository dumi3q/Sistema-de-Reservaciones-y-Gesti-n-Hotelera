using System.ComponentModel.DataAnnotations;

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

public class MesaController : ControllerBase

{

    private readonly HotelContext _contexto;

    public MesaController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpGet("Listar")]

    public async Task<IActionResult> Listar(CancellationToken cancellationToken)

    {

        var mesas = await _contexto.Mesas

            .AsNoTracking()

            .OrderBy(mesa => mesa.Numero)

            .Select(mesa => new

            {

                mesa.Numero,

                mesa.Activo

            })

            .ToListAsync(cancellationToken);

        return Ok(mesas);

    }

    [HttpPost("Crear")]

    public async Task<IActionResult> Crear(

        [FromBody] CrearMesaSolicitud datos,

        CancellationToken cancellationToken)

    {

        var mesa = new Mesa

        {

            Numero = datos.Numero.Trim(),

            Capacidad = datos.Capacidad,

            Ubicacion = datos.Ubicacion,

            Activo = true

        };

        _contexto.Mesas.Add(mesa);

        try

        {

            await _contexto.SaveChangesAsync(cancellationToken);

        }

        catch (DbUpdateException ex) when (

            ex.InnerException is SqlException { Number: 2601 or 2627 })

        {

            return Conflict(new { mensaje = "Ya existe una mesa con ese número." });

        }

        return StatusCode(StatusCodes.Status201Created, new

        {

            mesa.Id,

            mesa.Numero,

            mesa.Capacidad,

            mesa.Ubicacion,

            mesa.Activo

        });

    }

}

public sealed class CrearMesaSolicitud

{

    [Required(ErrorMessage = "Ingresa el número de la mesa.")]

    [StringLength(10, ErrorMessage = "El número admite hasta 10 caracteres.")]

    public string Numero { get; set; } = string.Empty;

    [Range(1, 255, ErrorMessage = "La capacidad debe estar entre 1 y 255.")]

    public byte Capacidad { get; set; }

    [Range(1, 3, ErrorMessage = "La ubicación debe ser 1, 2 o 3.")]

    public byte Ubicacion { get; set; }

}