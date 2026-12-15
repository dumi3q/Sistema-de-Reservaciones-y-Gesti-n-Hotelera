using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
namespace SistemaHotelero.AccesoDatos.Implementaciones;
/// <summary>Lee mesas, reservas, pedidos y saldos en consultas agrupadas mediante HotelContext.</summary>
public sealed class SalonRestauranteRepositorio(HotelContext db) : ISalonRestauranteRepositorio
{
    /// <summary>Busca capacidad y solapamientos sin devolver nombres ni datos de reservas ajenas.</summary>
    public Task<List<MesaDisponibleDto>> DisponiblesAsync(DateTime inicio, DateTime fin, byte personas, CancellationToken ct) =>
        db.Mesas.AsNoTracking().Where(m => m.Activo && m.Capacidad >= personas
            && !db.ReservacionesMesas.Any(r => r.MesaId == m.Id && (r.Estado == 1 || r.Estado == 2)
                && r.FechaInicioUtc < fin && r.FechaFinUtc > inicio))
            .OrderBy(m => m.Ubicacion).ThenBy(m => m.Numero)
            .Select(m => new MesaDisponibleDto(m.Id, m.Numero, m.Capacidad, m.Ubicacion)).ToListAsync(ct);

    /// <summary>Conserva llegadas sin cerrar aunque excedan su horario; calcula pagos netos incluyendo reversos.</summary>
    public async Task<SalonDatos> LeerSalonAsync(DateTime ahora, CancellationToken ct)
    {
        var mesas = await db.Mesas.AsNoTracking().Where(m => m.Activo).OrderBy(m => m.Numero)
            .Select(m => new MesaDisponibleDto(m.Id, m.Numero, m.Capacidad, m.Ubicacion)).ToListAsync(ct);
        var servicios = await db.ReservacionesMesas.AsNoTracking()
            .Where(r => r.Estado == 2 || (r.Estado == 1 && r.FechaInicioUtc <= ahora && r.FechaFinUtc > ahora))
            .Select(r => new ServicioMesaDatos(r.Id, r.MesaId, r.Estado, r.CantidadPersonas, r.FechaInicioUtc,
                r.Cliente.Persona.Nombres + " " + r.Cliente.Persona.Apellidos,
                r.PedidosRestaurantes.Select(p => p.EstadoPedido).ToList(),
                r.PedidosRestaurantes.Where(p => p.EstadoPedido != 7).Select(p => p.CuentaId).Distinct().ToList()))
            .ToListAsync(ct);
        var ids = servicios.SelectMany(s => s.CuentaIds).Distinct().ToArray();
        var cargos = await db.CargosCuenta.AsNoTracking().Where(c => ids.Contains(c.CuentaId))
            .GroupBy(c => c.CuentaId).Select(g => new { Id = g.Key, Total = g.Sum(c => c.Total) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
        var pagos = await db.Pagos.AsNoTracking().Where(p => ids.Contains(p.CuentaId) && p.Estado == 1)
            .GroupBy(p => p.CuentaId).Select(g => new { Id = g.Key, Total = g.Sum(p => p.Monto) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
        var reversos = await db.ReversosPagos.AsNoTracking().Where(r => ids.Contains(r.Pago.CuentaId) && r.Pago.Estado == 1)
            .GroupBy(r => r.Pago.CuentaId).Select(g => new { Id = g.Key, Total = g.Sum(r => r.Monto) }).ToDictionaryAsync(x => x.Id, x => x.Total, ct);
        var saldos = ids.ToDictionary(id => id, id => cargos.GetValueOrDefault(id) - pagos.GetValueOrDefault(id) + reversos.GetValueOrDefault(id));
        return new SalonDatos(mesas, servicios, saldos);
    }
}
