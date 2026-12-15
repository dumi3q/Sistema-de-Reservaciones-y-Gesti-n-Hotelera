using Microsoft.AspNetCore.Authorization;
using SistemaHotelero.API.Controllers.Servicios;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize]
public class ClienteController(IClienteLN _clienteLN, HotelContext db, IAuthorizationService autorizacion) : ControllerBase
{
    /// <summary>Entrega el catálogo para formularios de recepción sin suponer identificadores fijos.</summary>
    [Authorize(Policy = PermisosHospedaje.Clientes)]
    [HttpGet("TiposDocumento")]
    public async Task<IActionResult> TiposDocumento() =>
        this.Responder(await _clienteLN.ListarTiposDocumentoAsync());

    // GET api/Cliente/Listar?texto=perez&activo=true
    [Authorize(Policy = PermisosHospedaje.Clientes)]
    [HttpGet("Listar")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Listar(string? texto = null, bool? activo = null)
        => this.Responder(await _clienteLN.ListarAsync(texto, activo));

    [HttpGet("Obtener/{id:int}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Obtener(int id, CancellationToken cancellationToken)
    {
        var puedeGestionar = (await autorizacion.AuthorizeAsync(User, null, PermisosHospedaje.Clientes)).Succeeded;
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (!puedeGestionar && !await db.Clientes.AnyAsync(cliente => cliente.Id == id && cliente.Activo
                && db.Usuarios.Any(usuario => usuario.Id == usuarioId
                    && usuario.PersonaId == cliente.PersonaId), cancellationToken))
            return Forbid();

        return this.Responder(await _clienteLN.ObtenerAsync(new TCliente { Id = id }));
    }

    [Authorize(Policy = PermisosHospedaje.Clientes)]
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear([FromBody] TCliente datos)
        => this.Responder(await _clienteLN.CrearAsync(datos));

    [Authorize(Policy = PermisosHospedaje.Clientes)]
    [HttpPut("Modificar/{id:int}")]
    public async Task<IActionResult> Modificar(int id, [FromBody] TCliente datos)
    {
        datos.Id = id;
        return this.Responder(await _clienteLN.ModificarAsync(datos));
    }

    // Borrado lógico
    [Authorize(Policy = PermisosHospedaje.Clientes)]
    [HttpPatch("CambiarActivo/{id:int}")]
    public async Task<IActionResult> CambiarActivo(int id, [FromBody] clsCambioActivo datos)
        => this.Responder(await _clienteLN.CambiarActivoAsync(new TCliente { Id = id, Activo = datos.Activo }));
}
