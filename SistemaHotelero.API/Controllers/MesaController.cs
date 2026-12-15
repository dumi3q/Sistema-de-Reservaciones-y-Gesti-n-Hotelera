using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.API.Extensiones;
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
/// <summary>Consulta inventario y salón y mantiene operaciones administrativas de mesas.</summary>
    public class MesaController : ControllerBase
{
    private readonly HotelContext _contexto;
    private readonly ISalonRestauranteLN _salon;

    /// <summary>Recibe persistencia y lógica del salón mediante inyección de dependencias.</summary>
    public MesaController(HotelContext contexto, ISalonRestauranteLN salon)
    {
        _contexto = contexto;
        _salon = salon;
    }

    /// <summary>Disponibilidad pública sin datos de clientes, cuentas o reservas.</summary>
    [AllowAnonymous]
    [HttpGet("Disponibles")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Disponibles([FromQuery, Required] DateTimeOffset? inicio,
        [FromQuery, Required] DateTimeOffset? fin, [FromQuery, Range(1,255)] byte personas, CancellationToken ct)
        => this.Responder(await _salon.DisponiblesAsync(inicio!.Value.UtcDateTime, fin!.Value.UtcDateTime, personas, ct));

    /// <summary>Mapa operativo reservado al personal con permiso de gestionar pedidos.</summary>
    [HttpGet("Mapa")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Mapa(CancellationToken ct)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int id) return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, id, ct);
        if (actor is null || !(actor.EsAdministrador || actor.GestionaPedidos)) return Forbid();
        return Ok(new { ConsultadoUtc = DateTime.UtcNow, Mesas = await _salon.MapaAsync(ct) });
    }

    /// <summary>Lista el inventario autenticado; la búsqueda pública usa otro contrato sin datos privados.</summary>
    [HttpGet("Listar")]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        var mesas = await _contexto.Mesas
            .AsNoTracking()
            .OrderBy(mesa => mesa.Numero)
            .Select(mesa => new
            {
                mesa.Id,
                mesa.Numero,
                mesa.Capacidad,
                mesa.Ubicacion,
                mesa.Activo
            })
            .ToListAsync(cancellationToken);
        return Ok(mesas);
    }

    /// <summary>Crea una mesa únicamente para el administrador, validando número y capacidad.</summary>
    [HttpPost("Crear")]
    public async Task<IActionResult> Crear(
        [FromBody] CrearMesaSolicitud datos,
        CancellationToken cancellationToken)
    {
        var usuarioId = AccesoOperaciones.ObtenerUsuarioId(User);
        if (usuarioId is null)
            return Unauthorized();
        var actor = await AccesoOperaciones.ObtenerAsync(_contexto, usuarioId.Value, cancellationToken);
        if (actor is null || !actor.EsAdministrador)
            return Forbid();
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

    /// <summary>Protege las reservas vigentes al cambiar capacidad, ubicación o disponibilidad de la mesa.</summary>
    [HttpPut("Editar/{id:int}")]
    public async Task<IActionResult> Editar(
        int id, EditarMesaSolicitud solicitud, CancellationToken cancellationToken)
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
            var mesa = await _contexto.Mesas.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
            if (mesa is null)
                return NotFound(new { mensaje = "No se encontró la mesa." });
            var ahora = DateTime.UtcNow;
            var activo = solicitud.Activo ?? mesa.Activo;
            var hayReservasAfectadas = await _contexto.ReservacionesMesas.AnyAsync(
                reserva => reserva.MesaId == id && reserva.FechaFinUtc > ahora
                    && reserva.Estado != 3 && (!activo || reserva.CantidadPersonas > solicitud.Capacidad),
                cancellationToken);
            if (hayReservasAfectadas)
                return Conflict(new { mensaje = "El cambio afecta reservaciones vigentes de la mesa." });
            mesa.Numero = solicitud.Numero.Trim();
            mesa.Capacidad = solicitud.Capacidad;
            mesa.Ubicacion = solicitud.Ubicacion;
            mesa.Activo = activo;
            AuditoriaServicio.RegistrarExito(_contexto, User, "EDITAR", "Mesa", id);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return NoContent();
        }
        catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "Ya existe una mesa con ese número." });
        }
        catch (Exception error) when (error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new { mensaje = "Hubo otra operación simultánea. Volvé a intentar." });
        }
    }
    public sealed class EditarMesaSolicitud : CrearMesaSolicitud
    {
        public bool? Activo { get; set; }
    }
}
public class CrearMesaSolicitud
{
    [Required(ErrorMessage = "Ingresa el número de la mesa.")]
    [StringLength(10, ErrorMessage = "El número admite hasta 10 caracteres.")]
    public string Numero { get; set; } = string.Empty;
    [Range(1, 255, ErrorMessage = "La capacidad debe estar entre 1 y 255.")]
    public byte Capacidad { get; set; }
    [Range(1, 3, ErrorMessage = "La ubicación debe ser 1, 2 o 3.")]
    public byte Ubicacion { get; set; }
}
