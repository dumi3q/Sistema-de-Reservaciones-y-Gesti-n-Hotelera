using Microsoft.AspNetCore.Authorization;

using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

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

}