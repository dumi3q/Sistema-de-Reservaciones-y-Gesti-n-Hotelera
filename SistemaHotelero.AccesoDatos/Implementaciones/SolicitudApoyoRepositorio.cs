using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Lee catálogos mínimos y libera habitaciones con transacción e historial en HotelContext.</summary>
public sealed class SolicitudApoyoRepositorio(HotelContext db) : ISolicitudApoyoRepositorio
{
    /// <summary>Filtra habitaciones por titular activo o por asignación; el catálogo global requiere permiso en API.</summary>
    public Task<List<HabitacionServicioDto>> HabitacionesAsync(int? usuarioId, bool propias)
    {
        var rooms = db.Habitaciones.AsNoTracking();
        if (usuarioId is int id)
            rooms = propias ? rooms.Where(h => db.Estadias.Any(e => e.ReservacionHabitacion.HabitacionId == h.Id && e.Estado == 1 && e.CheckOutRealUtc == null
               && db.Usuarios.Any(u => u.Id == id && u.Activo && u.PersonaId == e.ReservacionHabitacion.Reservacion.Cliente.PersonaId)))
             : rooms.Where(h => db.SolicitudesServicios.Any(s => s.HabitacionId == h.Id && s.AsignadoAusuarioId == id && (s.Estado == 2 || s.Estado == 3)));
        return rooms.OrderBy(h => h.Edificio.Codigo).ThenBy(h => h.Numero).Select(h => new HabitacionServicioDto(h.Id, h.Edificio.Codigo + "-" + h.Numero, h.Edificio.Nombre, h.Estado,
          db.Estadias.Any(e => e.ReservacionHabitacion.HabitacionId == h.Id && e.Estado == 1 && e.CheckOutRealUtc == null))).ToListAsync();
    }
    /// <summary>No se puede asignar una tarea a un usuario desactivado o sin SOLICITUDES.ATENDER.</summary>
    public Task<List<PersonalServicioDto>> PersonalAsync() => db.Usuarios.AsNoTracking().Where(u => u.Activo
      && u.Rols.Any(r => r.Activo && (r.Nombre == "Administrador" || r.Permisos.Any(p => p.Codigo == "SOLICITUDES.ATENDER"))))
      .OrderBy(u => u.Persona.Nombres).Select(u => new PersonalServicioDto(u.Id, u.Persona.Nombres + " " + u.Persona.Apellidos)).ToListAsync();
    /// <summary>Revisa que el trabajo corresponda al ciclo de limpieza actual; impide liberar habitaciones ocupadas o bloqueadas.</summary>
    public async Task<Respuesta<HabitacionServicioDto>> LiberarAsync(int solicitudId, int usuarioId, string comentario)
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var tarea = await db.SolicitudesServicios.Include(s => s.TipoSolicitud).Include(s => s.Habitacion).ThenInclude(h => h.Edificio)
              .SingleOrDefaultAsync(s => s.Id == solicitudId && s.AsignadoAusuarioId == usuarioId);
            if (tarea is null) return Fail("No se encontró una tarea asignada a tu usuario.", CodigosRespuesta.NoEncontrado);
            if (tarea.Estado != 4 || tarea.TipoSolicitud.Area != 1 || tarea.EstadiaId != null) return Fail("La tarea debe ser de limpieza de una habitación vacía y estar completada.");
            var room = tarea.Habitacion;
            if (room.Estado != 4) return Fail("La habitación ya no está en limpieza. Actualizá antes de continuar.");
            var entradaLimpieza = await db.HistorialEstadosHabitacions.Where(h => h.HabitacionId == room.Id && h.EstadoNuevo == 4)
              .OrderByDescending(h => h.FechaUtc).Select(h => (DateTime?)h.FechaUtc).FirstOrDefaultAsync();
            if (entradaLimpieza is null || tarea.FechaSolicitudUtc < entradaLimpieza) return Fail("La tarea no pertenece al ciclo de limpieza actual. Pedí a recepción una nueva solicitud.");
            if (await db.Estadias.AnyAsync(e => e.ReservacionHabitacion.HabitacionId == room.Id && e.Estado == 1 && e.CheckOutRealUtc == null)) return Fail("La habitación tiene una estadía activa y no se puede liberar.");
            var hoy = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("America/Costa_Rica")));
            if (await db.BloqueosHabitacions.AnyAsync(b => b.HabitacionId == room.Id && b.Activo && b.FechaInicio <= hoy && b.FechaFin > hoy)) return Fail("La habitación tiene un bloqueo vigente.");
            if (await db.SolicitudesServicios.AnyAsync(s => s.HabitacionId == room.Id && s.Id != solicitudId && s.Estado < 4 && (s.TipoSolicitud.Area == 1 || s.TipoSolicitud.Area == 2))) return Fail("Quedan trabajos de limpieza o mantenimiento sin completar en esta habitación.");
            var ahora = DateTime.UtcNow;
            var motivo = $"Inspección de solicitud #{solicitudId}: {comentario}";
            room.Estado = 1;
            db.HistorialEstadosHabitacions.Add(new HistorialEstadosHabitacion
            {
                HabitacionId = room.Id,
                UsuarioId = usuarioId,
                EstadoAnterior = 4,
                EstadoNuevo = 1,
                FechaUtc = ahora,
                Motivo = motivo[..Math.Min(300, motivo.Length)]
            });
            db.HistorialSolicitudes.Add(new HistorialSolicitude
            {
                SolicitudId = solicitudId,
                UsuarioId = usuarioId,
                EstadoAnterior = 4,
                EstadoNuevo = 4,
                FechaUtc = ahora,
                Comentario = "Habitación lista: " + comentario[..Math.Min(comentario.Length, 280)]
            });
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return Respuesta<HabitacionServicioDto>.Ok(new(room.Id, room.Edificio.Codigo + "-" + room.Numero, room.Edificio.Nombre, room.Estado, false));
        }
        catch (DbUpdateConcurrencyException) { return Fail("Otro trabajador cambió la habitación. Actualizá la información."); }
        catch (Exception ex) when (ex is SqlException { Number: 1205 } || ex is DbUpdateException { InnerException: SqlException { Number: 1205 } }) { return Fail("Hubo otra operación simultánea. Actualizá la información."); }
    }
    /// <summary>Los conflictos de operación se presentan con HTTP 409 mediante el sobre común.</summary>
    private static Respuesta<HabitacionServicioDto> Fail(string message, string code = CodigosRespuesta.Conflicto) => Respuesta<HabitacionServicioDto>.Fail(message, code);
}
