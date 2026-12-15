using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;
namespace SistemaHotelero.LogicaNegocio.Implementacion;
/// <summary>Reglas de disponibilidad y prioridad de atención; consulta al repositorio sin escribir un estado visual.</summary>
public sealed class SalonRestauranteLN(ISalonRestauranteRepositorio repositorio) : ISalonRestauranteLN
{
    /// <summary>La búsqueda pública admite intervalos futuros de hasta doce horas y capacidad válida.</summary>
    public async Task<Respuesta<List<MesaDisponibleDto>>> DisponiblesAsync(DateTime inicio, DateTime fin, byte personas, CancellationToken ct)
    {
        if (inicio <= DateTime.UtcNow || fin <= inicio || fin - inicio > TimeSpan.FromHours(12) || personas == 0)
            return Respuesta<List<MesaDisponibleDto>>.Fail("Revisá el horario futuro, la duración (hasta 12 horas) y las personas.", CodigosRespuesta.Validacion);
        return Respuesta<List<MesaDisponibleDto>>.Ok(await repositorio.DisponiblesAsync(inicio, fin, personas, ct));
    }
    /// <summary>Prioriza pedidos listos, pendientes y en cocina antes de señalar deuda o servicio entregado.</summary>
    public async Task<List<MesaSalonDto>> MapaAsync(CancellationToken ct)
    {
        var ahora = DateTime.UtcNow;
        var datos = await repositorio.LeerSalonAsync(ahora, ct);
        return datos.Mesas.Select(m => {
            var servicio = datos.Servicios.Where(s => s.MesaId == m.Id).OrderByDescending(s => s.Estado == 2).ThenBy(s => s.InicioUtc).FirstOrDefault();
            if (servicio is null) return new MesaSalonDto(m.Id, m.Numero, m.Capacidad, m.Ubicacion, "Libre", null, null, 0, 0, [], 0);
            var estados = servicio.EstadosPedidos.Where(e => e != 7).ToArray();
            var saldo = servicio.CuentaIds.Sum(id => Math.Max(0, datos.Saldos.GetValueOrDefault(id)));
            var estado = servicio.Estado == 1 ? "Reservada"
                : estados.Any(e => e is 4 or 5) ? "Listo para servir"
                : estados.Any(e => e is 1 or 2) ? "Por tomar orden"
                : estados.Contains((byte)3) ? "En preparación"
                : estados.Length == 0 ? "Por tomar orden"
                : saldo > 0 ? "Por cobrar" : "Atendida";
            return new MesaSalonDto(m.Id, m.Numero, m.Capacidad, m.Ubicacion, estado, servicio.ReservacionMesaId,
                servicio.ClienteNombre, servicio.Personas, (int)Math.Max(0, (ahora - servicio.InicioUtc).TotalMinutes), servicio.CuentaIds, saldo);
        }).ToList();
    }
}
