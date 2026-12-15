using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Compone avisos desde registros reales y guarda lecturas sin modificar reservas, pedidos ni solicitudes.</summary>
public sealed class NotificacionRepositorio(HotelContext db) : INotificacionRepositorio
{
    private static readonly string[] ReservaEstados = ["", "pendiente de pago", "confirmada", "en curso", "finalizada", "cancelada"];
    private static readonly string[] PedidoEstados = ["", "pendiente", "confirmado", "en preparación", "listo", "en entrega", "entregado", "cancelado"];
    private static readonly string[] SolicitudEstados = ["", "pendiente", "asignada", "en proceso", "completada", "cancelada"];

    /// <summary>Filtra por titular o permiso vigente antes de construir la bandeja y sus marcas personales de lectura.</summary>
    public async Task<Respuesta<BandejaNotificacionesDto>> ListarAsync(int usuarioId, bool personal)
    {
        var ahora = DateTime.UtcNow;
        var actor = await db.Usuarios.AsNoTracking().Where(u => u.Id == usuarioId && u.Activo
                && (u.BloqueadoHastaUtc == null || u.BloqueadoHastaUtc <= ahora))
            .Select(u => new
            {
                u.PersonaId,
                Mesero = u.Rols.Any(r => r.Activo && (r.Nombre == "Administrador" || r.Permisos.Any(p => p.Codigo == "PEDIDOS.GESTIONAR"))),
                Servicios = u.Rols.Any(r => r.Activo && (r.Nombre == "Administrador" || r.Permisos.Any(p => p.Codigo == "SOLICITUDES.ATENDER")))
            }).SingleOrDefaultAsync();
        if (actor is null || (personal && !actor.Mesero && !actor.Servicios))
            return Respuesta<BandejaNotificacionesDto>.Fail("No tenés permiso para consultar estos avisos.", CodigosRespuesta.NoPermitido);
        var avisos = new List<NotificacionDto>();
        if (!personal)
        {
            var reservas = await db.Reservaciones.AsNoTracking().Where(r => r.Cliente.PersonaId == actor.PersonaId)
                .Select(r => new { r.Id, r.Codigo, r.Estado, r.RowVersion, Cambio = r.HistorialReservaciones.Select(h => (long?)h.Id).Max() ?? 0L, Fecha = r.HistorialReservaciones.Select(h => (DateTime?)h.FechaUtc).Max() ?? r.FechaCreacionUtc }).OrderByDescending(r => r.Fecha).ThenByDescending(r => r.Id).Take(100).ToListAsync();
            avisos.AddRange(reservas.Select(r => Aviso("reserva", r.Id, r.RowVersion, "Reserva " + r.Codigo, "Tu reserva está " + Nombre(ReservaEstados, r.Estado) + ".", r.Fecha, r.Cambio)));
        }
        if (!personal || actor.Mesero)
        {
            var pedidos = await db.PedidosRestaurantes.AsNoTracking().Where(p => personal ? p.EstadoPedido < 7 : p.Cliente.PersonaId == actor.PersonaId)
                .Select(p => new { p.Id, p.EstadoPedido, p.RowVersion, Cambio = p.HistorialPedidos.Select(h => (long?)h.Id).Max() ?? 0L, Fecha = p.HistorialPedidos.Select(h => (DateTime?)h.FechaUtc).Max() ?? p.FechaPedidoUtc }).OrderByDescending(p => p.Fecha).ThenByDescending(p => p.Id).Take(100).ToListAsync();
            avisos.AddRange(pedidos.Select(p => Aviso(personal ? "comanda" : "pedido", p.Id, p.RowVersion, "Pedido #" + p.Id, "El pedido está " + Nombre(PedidoEstados, p.EstadoPedido) + ".", p.Fecha, p.Cambio)));
        }
        if (!personal || actor.Servicios)
        {
            var solicitudes = await db.SolicitudesServicios.AsNoTracking().Where(s => personal ? s.AsignadoAusuarioId == usuarioId : s.SolicitadoPorUsuarioId == usuarioId)
                .Select(s => new
                {
                    s.Id,
                    s.Estado,
                    s.RowVersion,
                    Cambio = s.HistorialSolicitudes.Select(h => (long?)h.Id).Max() ?? 0L,
                    s.TipoSolicitud.Nombre,
                    Fecha = s.HistorialSolicitudes.Select(h => (DateTime?)h.FechaUtc).Max() ?? s.FechaSolicitudUtc
                }).OrderByDescending(s => s.Fecha).ThenByDescending(s => s.Id).Take(100).ToListAsync();
            avisos.AddRange(solicitudes.Select(s => Aviso(personal ? "tarea" : "solicitud", s.Id, s.RowVersion, s.Nombre + " · #" + s.Id, "La solicitud está " + Nombre(SolicitudEstados, s.Estado) + ".", s.Fecha, s.Cambio)));
        }
        var recientes = avisos.OrderByDescending(a => a.FechaUtc).ThenBy(a => a.Clave).Take(100).ToList();
        var claves = recientes.Select(a => a.Clave).ToList();
        var leidas = await db.Set<LecturaNotificacion>().AsNoTracking().Where(l => l.UsuarioId == usuarioId && claves.Contains(l.Clave)).Select(l => l.Clave).ToListAsync();
        var leidasSet = leidas.ToHashSet();
        return Respuesta<BandejaNotificacionesDto>.Ok(new(ahora, recientes.Select(a => a with { Leida = leidasSet.Contains(a.Clave) }).ToList()));
    }

    /// <summary>Valida pertenencia de cada versión antes de insertar. La transacción hace la operación idempotente entre dispositivos.</summary>
    public async Task<Respuesta<bool>> LeerAsync(int usuarioId, bool personal, IReadOnlyList<string> claves)
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var bandeja = await ListarAsync(usuarioId, personal);
            if (!bandeja.Success) return Respuesta<bool>.Fail(bandeja.Error ?? "No se pudo consultar la bandeja.", bandeja.Codigo ?? CodigosRespuesta.Error);
            var propias = bandeja.Data!.Notificaciones.Select(a => a.Clave).ToHashSet();
            if (claves.Any(c => !propias.Contains(c))) return Respuesta<bool>.Fail("Algunos avisos cambiaron. Actualizá antes de marcarlos.", CodigosRespuesta.Conflicto);
            var lista = claves.ToList();
            var existentes = await db.Set<LecturaNotificacion>().Where(l => l.UsuarioId == usuarioId && lista.Contains(l.Clave)).Select(l => l.Clave).ToListAsync();
            foreach (var clave in lista.Except(existentes)) db.Set<LecturaNotificacion>().Add(new() { UsuarioId = usuarioId, Clave = clave, LeidaUtc = DateTime.UtcNow });
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Respuesta<bool>.Ok(true);
        }
        catch (Exception error) when (error is SqlException { Number: 1205 } || error is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        { return Respuesta<bool>.Fail("Hubo otra lectura simultánea. Actualizá los avisos.", CodigosRespuesta.Conflicto); }
    }
    /// <summary>La clave cambia con RowVersion o una entrada nueva de historial: una actualización posterior vuelve a aparecer sin leer.</summary>
    private static NotificacionDto Aviso(string tipo, int id, byte[] version, string titulo, string detalle, DateTime fecha, long cambio)
        => new($"{tipo}:{id}:{Convert.ToHexString(version)}:{cambio}", tipo, id, titulo, detalle, DateTime.SpecifyKind(fecha, DateTimeKind.Utc), false);
    /// <summary>Conserva legible un estado futuro no contemplado por esta versión del cliente.</summary>
    private static string Nombre(string[] estados, byte estado) => estado < estados.Length ? estados[estado] : "actualizada";
}
