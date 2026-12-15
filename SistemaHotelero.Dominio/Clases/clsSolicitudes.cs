using System.ComponentModel.DataAnnotations;

namespace SistemaHotelero.Dominio.Clases;

// Cuerpo para crear una solicitud (huésped o personal)
public class clsNuevaSolicitud
{
    [Range(1, int.MaxValue)]
    public int HabitacionId { get; set; }
    [Range(1, int.MaxValue)]
    public int TipoSolicitudId { get; set; }
    [Required, StringLength(500, MinimumLength = 1)]
    public string Descripcion { get; set; } = null!;

    // 1 Baja, 2 Media, 3 Alta. Si no se envía: Media.
    public byte? Prioridad { get; set; }
    public DateTime? FechaPreferidaUtc { get; set; }
}

// Filtros opcionales de api/Solicitud/Listar
public class clsFiltroSolicitud
{
    public byte? Estado { get; set; }
    public byte? Area { get; set; }
    public byte? Prioridad { get; set; }
    public int? HabitacionId { get; set; }
    public int? AsignadoAUsuarioId { get; set; }
    public bool SoloAbiertas { get; set; }
}

public class clsAsignacionSolicitud
{
    [Range(1, int.MaxValue)]
    public int AsignadoAUsuarioId { get; set; }
    [StringLength(500)]
    public string? Comentario { get; set; }

    /// <summary>Si se envía, impide modificar datos distintos a los que se revisaron en pantalla.</summary>
    [StringLength(32)]
    public string? VersionEsperada { get; set; }
}

public class clsComentarioSolicitud
{
    [StringLength(500)]
    public string? Comentario { get; set; }

    /// <summary>Si se envía, impide modificar datos distintos a los que se revisaron en pantalla.</summary>
    [StringLength(32)]
    public string? VersionEsperada { get; set; }
}
