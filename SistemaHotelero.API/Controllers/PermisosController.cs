using Microsoft.AspNetCore.Authorization;

using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;
using System.Security.Claims;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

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
        var idDelToken = User.FindFirst(ClaimTypes.NameIdentifier)?.Value

    ?? User.FindFirst("sub")?.Value;

        if (!int.TryParse(idDelToken, out var usuarioId))

        {

            return Unauthorized();

        }

        var tienePermiso = await _contexto.Usuarios.AnyAsync(

            usuario => usuario.Id == usuarioId

                && usuario.Activo

                && usuario.Rols.Any(rol => rol.Activo

                    && rol.Permisos.Any(permiso => permiso.Codigo == "PRUEBA.LISTAR")),

            cancellationToken);

        if (!tienePermiso)

        {

            return Forbid();

        }

        var permisos = await _contexto.Permisos

            .OrderBy(permiso => permiso.Codigo)

            .Select(permiso => new

            {

                permiso.Id,

                permiso.Codigo,

                permiso.Descripcion

            })

            .ToListAsync(cancellationToken);

        return Ok(permisos);

    }

}                  