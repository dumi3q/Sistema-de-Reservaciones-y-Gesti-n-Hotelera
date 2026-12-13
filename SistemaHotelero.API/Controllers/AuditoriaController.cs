using System.ComponentModel.DataAnnotations;

using System.Security.Claims;

using Microsoft.AspNetCore.Authorization;

using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Authorize]

[Route("api/[controller]")]

[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]

public class AuditoriaController : ControllerBase

{

    private readonly HotelContext _contexto;

    public AuditoriaController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpGet("Listar")]

    public async Task<IActionResult> Listar(

        CancellationToken cancellationToken,

        [FromQuery, StringLength(100)] string? entidad = null,

        [FromQuery, Range(1, int.MaxValue / 100)] int pagina = 1,

        [FromQuery, Range(1, 100)] int tamanoPagina = 20)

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

        if (!esAdministrador)

            return Forbid();

        var consulta = _contexto.Auditoria.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(entidad))

        {

            var filtro = entidad.Trim();

            consulta = consulta.Where(registro => registro.Entidad == filtro);

        }

        var total = await consulta.CountAsync(cancellationToken);

        var registros = await consulta

            .OrderByDescending(registro => registro.FechaUtc)

            .ThenByDescending(registro => registro.Id)

            .Skip((pagina - 1) * tamanoPagina)

            .Take(tamanoPagina)

            .Select(registro => new

            {

                registro.Id,

                registro.UsuarioId,

                NombreUsuario = registro.Usuario != null

                    ? registro.Usuario.NombreUsuario

                    : null,

                registro.Accion,

                registro.Entidad,

                registro.EntidadId,

                registro.FechaUtc,

                registro.Resultado,

                registro.DatosNoSensibles

            })

            .ToListAsync(cancellationToken);

        return Ok(new { pagina, tamanoPagina, total, registros });

    }

}