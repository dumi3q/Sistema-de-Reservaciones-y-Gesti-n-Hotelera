using System.Data;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Construye el panel desde HotelContext, con lecturas consistentes y sin exponer códigos de puerta o datos financieros.</summary>
public sealed class PanelRepositorio(HotelContext db) : IPanelRepositorio
{
    /// <summary>Reconcilia estados con estadías, bloqueos y noches de hoy; la agenda conserva fechas y registros reales.</summary>
    public async Task<PanelResumenDto> ResumenAsync(DateOnly desde, DateOnly hasta)
    {
        var ahora = DateTime.UtcNow;
        var hoy = DateOnly.FromDateTime(ahora.AddHours(-6));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var habitaciones = await db.Habitaciones.AsNoTracking().Select(h => new
        {
            h.Id,
            h.Estado,
            h.EdificioId,
            h.Edificio.Codigo,
            h.Edificio.Nombre,
            Alojada = db.Estadias.Any(e => e.Estado == 1 && e.CheckOutRealUtc == null && e.ReservacionHabitacion.HabitacionId == h.Id),
            Reservada = db.ReservacionNoches.Any(n => n.HabitacionId == h.Id && n.Activa && n.Fecha == hoy),
            Bloqueada = db.BloqueosHabitacions.Any(b => b.HabitacionId == h.Id && b.Activo && b.FechaInicio <= hoy && hoy < b.FechaFin)
        }).ToListAsync();
        var personas = await db.Estadias.Where(e => e.Estado == 1 && e.CheckOutRealUtc == null)
            .SumAsync(e => (int?)(e.ReservacionHabitacion.Adultos + e.ReservacionHabitacion.Ninos)) ?? 0;
        var lineas = await db.ReservacionHabitaciones.AsNoTracking()
            .Where(l => l.Reservacion.Estado >= 2 && l.Reservacion.Estado <= 4
                && ((l.FechaInicio >= desde && l.FechaInicio < hasta) || (l.FechaFin >= desde && l.FechaFin < hasta)))
            .Select(l => new
            {
                l.Id,
                l.ReservacionId,
                l.Reservacion.Codigo,
                Cliente = l.Reservacion.Cliente.Persona.Nombres + " " + l.Reservacion.Cliente.Persona.Apellidos,
                Habitacion = l.Habitacion.Edificio.Codigo + "-" + l.Habitacion.Numero,
                Personas = (int)l.Adultos + l.Ninos,
                l.FechaInicio,
                l.FechaFin,
                CheckIn = l.Estadia == null ? (DateTime?)null : l.Estadia.CheckInRealUtc,
                CheckOut = l.Estadia == null ? (DateTime?)null : l.Estadia.CheckOutRealUtc
            }).ToListAsync();
        await tx.CommitAsync();
        var estados = habitaciones.Select(h => new
        {
            h.EdificioId,
            h.Codigo,
            h.Nombre,
            Estado = h.Alojada ? (byte)3 : h.Estado == 1 && h.Bloqueada ? (byte)6 : h.Estado == 1 && h.Reservada ? (byte)2 : h.Estado
        }).ToList();
        var movimientos = new List<PanelMovimientoDto>();
        foreach (var linea in lineas)
        {
            if (linea.FechaInicio >= desde && linea.FechaInicio < hasta)
                movimientos.Add(new(linea.Id, linea.ReservacionId, linea.Codigo, linea.Cliente, linea.Habitacion, linea.Personas, linea.FechaInicio, "Llegada", ComoUtc(linea.CheckIn)));
            if (linea.FechaFin >= desde && linea.FechaFin < hasta)
                movimientos.Add(new(linea.Id, linea.ReservacionId, linea.Codigo, linea.Cliente, linea.Habitacion, linea.Personas, linea.FechaFin, "Salida", ComoUtc(linea.CheckOut)));
        }
        return new(ahora, hoy, habitaciones.Count, personas,
            Enumerable.Range(1, 7).Select(i => new PanelEstadoDto((byte)i, estados.Count(e => e.Estado == i))).ToList(),
            estados.GroupBy(h => h.EdificioId).Select(g => new PanelEdificioDto(g.Key, g.First().Codigo, g.First().Nombre, g.Count(), g.Count(h => h.Estado == 1))).OrderBy(g => g.Codigo).ToList(),
            movimientos.OrderBy(m => m.Fecha).ThenBy(m => m.CodigoReserva).ThenBy(m => m.LineaId).ToList());
    }
    /// <summary>SQL datetime2 no conserva Kind; la API debe identificar explícitamente las fechas almacenadas en UTC.</summary>
    private static DateTime? ComoUtc(DateTime? value)
        => value is DateTime fecha ? DateTime.SpecifyKind(fecha, DateTimeKind.Utc) : null;

}
