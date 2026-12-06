using System.ComponentModel.DataAnnotations;

using System.Data;

using System.Security.Claims;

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

public class ReservacionMesaController : ControllerBase

{

    private const byte EstadoInicial = 1;

    private readonly HotelContext _contexto;

    public ReservacionMesaController(HotelContext contexto)

    {

        _contexto = contexto;

    }

    [HttpPost("Crear")]

    public async Task<IActionResult> Crear(

        [FromBody] CrearReservacionMesaSolicitud solicitud,

        CancellationToken cancellationToken)

    {

        var idDelToken = User.FindFirstValue(ClaimTypes.NameIdentifier)

            ?? User.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))

            return Unauthorized();

        var ahora = DateTime.UtcNow;

        var inicio = TruncarASegundos(solicitud.FechaInicioUtc.GetValueOrDefault().UtcDateTime);

        var fin = TruncarASegundos(solicitud.FechaFinUtc.GetValueOrDefault().UtcDateTime);

        if (inicio < ahora || fin <= inicio)

        {

            return BadRequest(new

            {

                mensaje = "La entrada debe ser futura y la salida debe ser posterior a la entrada."

            });

        }

        try

        {

            await using var transaccion = await _contexto.Database

                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var usuario = await _contexto.Usuarios

                .Where(item => item.Id == usuarioId

                    && item.Activo

                    && (item.BloqueadoHastaUtc == null || item.BloqueadoHastaUtc <= ahora))

                .Select(item => new

                {

                    item.PersonaId,

                    EsAdministrador = item.Rols.Any(

                        rol => rol.Activo && rol.Nombre == "Administrador")

                })

                .SingleOrDefaultAsync(cancellationToken);

            if (usuario is null)

                return Forbid();

            var clienteValido = await _contexto.Clientes.AnyAsync(

                cliente => cliente.Id == solicitud.ClienteId

                    && cliente.Activo

                    && (usuario.EsAdministrador || cliente.PersonaId == usuario.PersonaId),

                cancellationToken);

            if (!clienteValido)

                return NotFound(new { mensaje = "No se encontró un cliente activo para esta reservación." });

            var mesa = await _contexto.Mesas

                .AsNoTracking()

                .SingleOrDefaultAsync(item => item.Id == solicitud.MesaId && item.Activo, cancellationToken);

            if (mesa is null)

                return NotFound(new { mensaje = "No se encontró una mesa activa con ese ID." });

            if (solicitud.CantidadPersonas > mesa.Capacidad)

                return BadRequest(new { mensaje = "La cantidad de personas supera la capacidad de la mesa." });

            var horarioOcupado = await _contexto.ReservacionesMesas.AnyAsync(

                reserva => reserva.MesaId == mesa.Id

                    && reserva.FechaInicioUtc < fin

                    && reserva.FechaFinUtc > inicio,

                cancellationToken);

            if (horarioOcupado)

                return Conflict(new { mensaje = "La mesa ya tiene una reservación que coincide con ese horario." });

            var nueva = new ReservacionesMesa

            {

                MesaId = mesa.Id,

                ClienteId = solicitud.ClienteId,

                FechaInicioUtc = inicio,

                FechaFinUtc = fin,

                CantidadPersonas = solicitud.CantidadPersonas,

                Observaciones = solicitud.Observaciones?.Trim(),

                Estado = EstadoInicial

            };

            _contexto.ReservacionesMesas.Add(nueva);

            await _contexto.SaveChangesAsync(cancellationToken);

            AuditoriaServicio.RegistrarExito(_contexto, User, "CREAR", "ReservacionMesa", nueva.Id);

            await _contexto.SaveChangesAsync(cancellationToken);

            await transaccion.CommitAsync(cancellationToken);

            return StatusCode(StatusCodes.Status201Created, new

            {

                reservacionMesaId = nueva.Id,

                nueva.MesaId,

                nueva.ClienteId,

                nueva.FechaInicioUtc,

                nueva.FechaFinUtc,

                nueva.CantidadPersonas,

                nueva.Estado

            });

        }

        catch (Exception error) when (

            error is SqlException { Number: 1205 } ||

            error is DbUpdateException { InnerException: SqlException { Number: 1205 } })

        {

            return Conflict(new { mensaje = "Hubo otra reservación simultánea. Volvé a consultar el horario." });

        }

    }

    private static DateTime TruncarASegundos(DateTime fecha)

    {

        return fecha.AddTicks(-(fecha.Ticks % TimeSpan.TicksPerSecond));

    }

    public sealed class CrearReservacionMesaSolicitud

    {

        [Range(1, int.MaxValue)]

        public int MesaId { get; set; }

        [Range(1, int.MaxValue)]

        public int ClienteId { get; set; }

        [Required]

        public DateTimeOffset? FechaInicioUtc { get; set; }

        [Required]

        public DateTimeOffset? FechaFinUtc { get; set; }

        [Range(1, 255)]

        public byte CantidadPersonas { get; set; }

        [StringLength(500)]

        public string? Observaciones { get; set; }

    }

}