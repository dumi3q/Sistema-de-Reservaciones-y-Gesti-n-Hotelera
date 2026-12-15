using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Proyecta el catálogo comercial sin incluir reservas ni información de huéspedes.</summary>
public sealed class CatalogoHospedajeRepositorio(HotelContext contexto) : ICatalogoHospedajeRepositorio
{
    /// <summary>Lee ambas colecciones sin seguimiento; no modifica el inventario.</summary>
    public async Task<CatalogoHospedajeDto> ObtenerAsync(CancellationToken cancellationToken)
    {
        var edificios = await contexto.Edificios.AsNoTracking().Where(e => e.Activo)
            .OrderBy(e => e.Codigo)
            .Select(e => new EdificioPublicoDto(e.Id, e.Codigo, e.Nombre, e.CantidadPisos, e.Descripcion))
            .ToListAsync(cancellationToken);
        var habitaciones = await contexto.Habitaciones.AsNoTracking()
            .Where(h => h.Edificio.Activo && h.TipoHabitacion.Activo)
            .OrderBy(h => h.Edificio.Codigo).ThenBy(h => h.Piso).ThenBy(h => h.Numero)
            .Select(h => new HabitacionPublicaDto
            {
                Id = h.Id,
                EdificioId = h.EdificioId,
                EdificioCodigo = h.Edificio.Codigo,
                Numero = h.Numero,
                Piso = h.Piso,
                Tipo = h.TipoHabitacion.Nombre,
                Descripcion = h.TipoHabitacion.Descripcion,
                Adultos = h.TipoHabitacion.CapacidadAdultos,
                Ninos = h.TipoHabitacion.CapacidadNinos,
                Capacidad = h.TipoHabitacion.CapacidadMaxima,
                PrecioBase = h.TipoHabitacion.PrecioBasePorNoche,
                Amenidades = h.HabitacionAmenidades.OrderBy(a => a.Amenidad.Nombre)
                    .Select(a => a.Amenidad.Nombre).ToList(),
                Fotos = h.FotosHabitacions.OrderByDescending(f => f.EsPrincipal).ThenBy(f => f.Orden)
                    .Select(f => f.Url).ToList()
            }).ToListAsync(cancellationToken);
        return new CatalogoHospedajeDto { Edificios = edificios, Habitaciones = habitaciones };
    }
}
