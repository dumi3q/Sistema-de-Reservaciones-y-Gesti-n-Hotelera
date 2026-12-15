using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Lee SQL con HotelContext sin escribir al consultar estadías o precios.</summary>
public sealed class PedidoClienteRepositorio(HotelContext db) : IPedidoClienteRepositorio
{
    /// <summary>Restringe los destinos al titular autenticado, estadía activa y cuenta abierta.</summary>
    public Task<List<EstadiaPedidoDto>> EstadiasPropiasAsync(int usuarioId, CancellationToken ct) =>
        db.Estadias.AsNoTracking()
            .Where(e => e.Estado == (byte)EstadoEstadia.Activa && e.CheckOutRealUtc == null
                && e.ReservacionHabitacion.Reservacion.Cliente.Activo
                && db.Usuarios.Any(u => u.Id == usuarioId && u.Activo
                    && u.PersonaId == e.ReservacionHabitacion.Reservacion.Cliente.PersonaId)
                && e.ReservacionHabitacion.Reservacion.Cuenta != null
                && e.ReservacionHabitacion.Reservacion.Cuenta.Estado == (byte)EstadoCuenta.Abierta
                && e.ReservacionHabitacion.Reservacion.Cuenta.FechaCierreUtc == null)
            .OrderBy(e => e.ReservacionHabitacion.Habitacion.Numero)
            .Select(e => new EstadiaPedidoDto(e.Id, e.ReservacionHabitacion.Reservacion.ClienteId,
                e.ReservacionHabitacion.Reservacion.Cuenta!.Id, e.ReservacionHabitacion.Habitacion.Numero,
                e.ReservacionHabitacion.Habitacion.Edificio.Nombre)).ToListAsync(ct);

    /// <summary>Solo cotiza platillos activos, disponibles y pertenecientes a categorías activas.</summary>
    public Task<List<PrecioPlatilloDto>> PreciosAsync(int[] ids, CancellationToken ct) =>
        db.Platillos.AsNoTracking().Where(p => ids.Contains(p.Id) && p.Activo && p.Disponible && p.Categoria.Activo && p.Precio > 0)
            .Select(p => new PrecioPlatilloDto(p.Id, p.Precio)).ToListAsync(ct);

    /// <summary>Obtiene el porcentaje vigente del restaurante con el mismo orden que el contrato anterior.</summary>
    public async Task<decimal> ImpuestoAsync(DateOnly fecha, CancellationToken ct) =>
        await db.Impuestos.AsNoTracking().Where(i => i.Activo && i.Ambito == (byte)AmbitoImpuesto.Restaurante
            && i.VigenteDesde <= fecha && (i.VigenteHasta == null || i.VigenteHasta >= fecha))
            .OrderByDescending(i => i.VigenteDesde).ThenByDescending(i => i.Id)
            .Select(i => (decimal?)i.Porcentaje).FirstOrDefaultAsync(ct) ?? 0m;
}
